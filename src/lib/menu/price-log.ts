// Nhật ký đổi giá: so giá trước và sau khi lưu, ghi lại từng thay đổi (ai đổi, món nào, cỡ nào, từ bao nhiêu sang bao nhiêu).
// Phần so sánh không phụ thuộc database để dễ viết test; phần ghi nhận một transaction (tx) hoặc db.
import type { Prisma } from "@/generated/prisma/client";
import type { MenuDoc } from "./history";

export type PricedState = { name: string; priceCents: number | null; variants: { name: string; priceCents: number }[] };
export type PriceDelta = { sizeName: string | null; oldCents: number | null; newCents: number | null };
export type PriceSource = "edit" | "quick" | "replace" | "restore";

const sizeKey = (s: string) => s.trim().toLowerCase();
const dishKey = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");

/**
 * Những giá đã đổi của một món.
 * - Không có cỡ: so giá chính.
 * - Có cỡ: so từng cỡ theo tên (cỡ mới: old = null; cỡ bị bỏ: new = null).
 * - Chuyển từ một giá sang có cỡ (hoặc ngược lại): giá chính bị bỏ / thêm, kèm các cỡ.
 */
export function priceDiff(before: PricedState, after: PricedState): PriceDelta[] {
  const out: PriceDelta[] = [];
  const hadSizes = before.variants.length > 0;
  const hasSizes = after.variants.length > 0;
  if (!hadSizes && !hasSizes) {
    if (before.priceCents !== after.priceCents) out.push({ sizeName: null, oldCents: before.priceCents, newCents: after.priceCents });
    return out;
  }
  if (!hadSizes && before.priceCents !== null) out.push({ sizeName: null, oldCents: before.priceCents, newCents: null });
  const old = new Map(before.variants.map((v) => [sizeKey(v.name), v]));
  const seen = new Set<string>();
  for (const v of after.variants) {
    const k = sizeKey(v.name);
    seen.add(k);
    const prev = old.get(k);
    if (!prev) out.push({ sizeName: v.name, oldCents: null, newCents: v.priceCents });
    else if (prev.priceCents !== v.priceCents) out.push({ sizeName: v.name, oldCents: prev.priceCents, newCents: v.priceCents });
  }
  for (const v of before.variants) if (!seen.has(sizeKey(v.name))) out.push({ sizeName: v.name, oldCents: v.priceCents, newCents: null });
  if (!hasSizes && after.priceCents !== null) out.push({ sizeName: null, oldCents: null, newCents: after.priceCents });
  return out;
}

/** Đổi giá giữa hai bản menu (thay cả menu, khôi phục): chỉ những món có ở cả hai bản (khớp theo tên). */
export function menuPriceDiff(before: MenuDoc, after: MenuDoc): { itemName: string; deltas: PriceDelta[] }[] {
  const old = new Map<string, PricedState>();
  for (const c of before.categories) for (const it of c.items) if (!old.has(dishKey(it.name))) old.set(dishKey(it.name), it);
  const out: { itemName: string; deltas: PriceDelta[] }[] = [];
  const done = new Set<string>();
  for (const c of after.categories)
    for (const it of c.items) {
      const k = dishKey(it.name);
      const prev = old.get(k);
      if (!prev || done.has(k)) continue;
      done.add(k);
      const deltas = priceDiff(prev, it);
      if (deltas.length) out.push({ itemName: it.name, deltas });
    }
  return out;
}

type Tx = Pick<Prisma.TransactionClient, "priceChange">;

export async function logPriceChanges(
  tx: Tx,
  restaurantId: string,
  rows: { itemId?: string | null; itemName: string; deltas: PriceDelta[] }[],
  source: PriceSource,
  byEmail: string | null,
) {
  const data = rows.flatMap((r) => r.deltas.map((d) => ({ restaurantId, itemId: r.itemId ?? null, itemName: r.itemName, ...d, source, byEmail })));
  if (data.length) await tx.priceChange.createMany({ data });
  return data.length;
}
