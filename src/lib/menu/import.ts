import "server-only";
import { after } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { MAX_VARIANTS } from "./format";
import { readMenuDoc, replaceMenu, takeSnapshot } from "./history";
import { removeJobFile } from "./jobs";
import { optionGroupsInput, writeOptionGroups } from "./options";
import { logPriceChanges, menuPriceDiff } from "./price-log";

// Lưu món AI đọc được vào menu của một quán. Dùng chung cho:
// - màn hình duyệt (nhân viên xem lại từng món rồi bấm Add),
// - nút "Approve all" ở Bulk upload (chỉ những file không cần sửa gì, xem cleanJob).

// Một menu PDF nhiều trang có thể tới vài trăm món (AI đọc tối đa 400 món mỗi file).
export const MAX_IMPORT_DISHES = 400;

export const importInput = z.object({
  // "add": thêm vào menu đang có; "replace": thay cả menu (món trùng tên giữ ảnh, nhãn và lượt bấm)
  mode: z.enum(["add", "replace"]).default("add"),
  // File ở trang Bulk upload: đánh dấu đã thêm vào menu
  jobId: z.string().min(1).max(40).optional(),
  categories: z
    .array(
      z.object({
        name: z.string().trim().min(1, "Each category needs a name").max(60),
        items: z
          .array(
            z.object({
              name: z.string().trim().min(1, "Each dish needs a name").max(120),
              description: z.string().trim().max(500).nullable(),
              priceCents: z.number().int().min(0).max(10_000_000).nullable(),
              variants: z
                .array(z.object({ name: z.string().trim().min(1).max(30), priceCents: z.number().int().min(0).max(10_000_000) }))
                .max(MAX_VARIANTS)
                .default([]),
              optionGroups: optionGroupsInput,
            }),
          )
          .max(MAX_IMPORT_DISHES),
      }),
    )
    .max(60),
});
export type ImportMenuInput = z.input<typeof importInput>;
type ImportMenuData = z.output<typeof importInput>;

/**
 * Lưu các món vào menu. Lưu bản menu cũ vào History trước.
 * - add: món vào danh mục cùng tên nếu đã có (không phân biệt hoa thường), nếu chưa thì tạo danh mục mới.
 * - replace: menu sau khi lưu đúng bằng danh sách này (xem replaceMenu).
 * Lưu tất cả trong một lần: lỗi thì không lưu món nào. Người gọi tự kiểm tra quyền và xóa lưu đệm trang khách.
 */
export async function applyMenuImport(restaurantId: string, byEmail: string | null, data: ImportMenuData): Promise<{ added: number; newCategories: number }> {
  const total = data.categories.reduce((n, c) => n + c.items.length, 0);
  if (total === 0) throw new Error("USER:Choose at least one dish to add");
  if (total > MAX_IMPORT_DISHES) throw new Error(`USER:Add up to ${MAX_IMPORT_DISHES} dishes at a time`);
  if (data.jobId) {
    const job = await db.menuJob.findFirst({ where: { id: data.jobId, restaurantId }, select: { status: true } });
    if (!job) throw new Error("USER:This upload was not found. Please reload the page.");
    if (job.status === "APPLIED") throw new Error("USER:This file was already added to the menu.");
  }

  const result = await db.$transaction(
    async (tx) => {
      await takeSnapshot(
        tx,
        restaurantId,
        data.mode === "replace" ? "replace" : "import",
        data.mode === "replace" ? `Before replacing the menu with ${total} ${total === 1 ? "dish" : "dishes"} from a file` : `Before adding ${total} ${total === 1 ? "dish" : "dishes"} from a file`,
        byEmail,
      );
      if (data.jobId) {
        // Chỉ một người (hoặc một lần bấm) được thêm file này: hai người bấm cùng lúc thì người sau báo lỗi
        const claimed = await tx.menuJob.updateMany({ where: { id: data.jobId, status: { not: "APPLIED" } }, data: { status: "APPLIED" } });
        if (claimed.count === 0) throw new Error("USER:This file was already added to the menu.");
      }

      if (data.mode === "replace") {
        const before = await tx.category.count({ where: { restaurantId } });
        // Món không có nhóm tùy chọn trong file mới: giữ nhóm đang có (AI có thể bỏ sót)
        const categories = data.categories.map((c) => ({ ...c, items: c.items.map((it) => ({ ...it, optionGroups: it.optionGroups.length ? it.optionGroups : undefined })) }));
        const beforeDoc = await readMenuDoc(tx, restaurantId);
        await replaceMenu(tx, restaurantId, { version: 1, categories });
        await logPriceChanges(tx, restaurantId, menuPriceDiff(beforeDoc, await readMenuDoc(tx, restaurantId)), "replace", byEmail);
        return { added: total, newCategories: Math.max(0, data.categories.length - before) };
      }

      const existing = await tx.category.findMany({ where: { restaurantId }, select: { id: true, name: true, position: true } });
      const byName = new Map(existing.map((c) => [c.name.trim().toLowerCase(), c.id]));
      let nextCatPos = existing.reduce((m, c) => Math.max(m, c.position), -1) + 1;
      let added = 0;
      let newCategories = 0;
      for (const cat of data.categories) {
        if (cat.items.length === 0) continue;
        let categoryId = byName.get(cat.name.toLowerCase());
        if (!categoryId) {
          categoryId = (await tx.category.create({ data: { restaurantId, name: cat.name, position: nextCatPos++ } })).id;
          byName.set(cat.name.toLowerCase(), categoryId);
          newCategories++;
        }
        const last = await tx.menuItem.aggregate({ where: { categoryId }, _max: { position: true } });
        let pos = (last._max.position ?? -1) + 1;
        for (const it of cat.items) {
          // Cỡ: cần ít nhất 2; chỉ 1 cỡ thì coi như một giá
          const variants = it.variants.length >= 2 ? it.variants : [];
          const priceCents = variants.length ? Math.min(...variants.map((v) => v.priceCents)) : (it.variants[0]?.priceCents ?? it.priceCents);
          const created = await tx.menuItem.create({
            data: {
              restaurantId,
              categoryId,
              name: it.name,
              description: it.description || null,
              priceCents,
              position: pos++,
              variants: { create: variants.map((v, i) => ({ name: v.name, priceCents: v.priceCents, position: i })) },
            },
            select: { id: true },
          });
          if (it.optionGroups.length) await writeOptionGroups(tx, created.id, it.optionGroups, { replace: false });
          added++;
        }
      }
      return { added, newCategories };
    },
    { timeout: 60_000 }, // vài trăm món trên database ở xa có thể mất vài giây (mặc định chỉ chờ 5 giây)
  );
  if (data.jobId) after(() => removeJobFile(data.jobId!)); // file gốc không cần nữa
  return result;
}
