import "server-only";
import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { MAX_OPTION_CHOICES, MAX_OPTION_GROUPS, optionGroupProblem, type OptionGroupValue } from "./format";

// Nhóm tùy chọn của món: kiểm tra dữ liệu gửi lên và ghi vào database (thay toàn bộ nhóm của món).

export const optionGroupsInput = z
  .array(
    z.object({
      name: z.string().trim().min(1, "Each option group needs a name").max(60),
      minSelect: z.number().int().min(0).max(50),
      maxSelect: z.number().int().min(1).max(50),
      choices: z
        .array(z.object({ name: z.string().trim().min(1).max(80), priceCents: z.number().int().min(0).max(1_000_000) }))
        .min(1)
        .max(MAX_OPTION_CHOICES, `Up to ${MAX_OPTION_CHOICES} choices per group`),
    }),
  )
  .max(MAX_OPTION_GROUPS, `Up to ${MAX_OPTION_GROUPS} option groups per item`)
  .default([])
  .superRefine((groups, ctx) => {
    for (const g of groups) {
      const p = optionGroupProblem(g);
      if (p) ctx.addIssue({ code: "custom", message: p });
    }
  });

/** Xóa nhóm cũ của món rồi ghi lại theo đúng thứ tự. */
export async function writeOptionGroups(tx: Prisma.TransactionClient, itemId: string, groups: OptionGroupValue[], { replace = true } = {}) {
  if (replace) await tx.optionGroup.deleteMany({ where: { itemId } });
  for (const [position, g] of groups.entries()) {
    await tx.optionGroup.create({
      data: {
        itemId,
        name: g.name.trim(),
        minSelect: g.minSelect,
        maxSelect: g.maxSelect,
        position,
        choices: { create: g.choices.map((c, i) => ({ name: c.name.trim(), priceCents: c.priceCents, position: i })) },
      },
    });
  }
}
