// Duyệt nhanh ở Bulk upload: file nào thêm thẳng vào menu được, không cần xem từng món.
// Không phụ thuộc database, dễ viết test.
import { priceWarning } from "./compare";

type ResultDish = { name?: unknown; priceCents?: unknown; variants?: unknown };

/** Số món thiếu giá hoặc giá $0 trong kết quả AI đọc (cùng quy tắc với màn hình duyệt). */
export function jobPriceWarnings(result: unknown): number {
  const cats = (result as { categories?: { items?: ResultDish[] }[] } | null)?.categories;
  if (!Array.isArray(cats)) return 0;
  let n = 0;
  for (const c of cats)
    for (const it of c.items ?? []) {
      const variants = Array.isArray(it.variants) ? (it.variants as { name: string; priceCents: number }[]) : [];
      const priceCents = typeof it.priceCents === "number" ? it.priceCents : null;
      if (priceWarning({ priceCents, variants })) n++;
    }
  return n;
}

/**
 * File có duyệt nhanh được không (không cần người xem từng món):
 * - "clean": quán chưa có món nào và không món nào thiếu giá / giá $0 → thêm nguyên như AI đọc.
 * - "warnings": có món cần xem giá.
 * - "has-menu": quán đã có menu (phải chọn thêm vào hay thay cả menu) → mở màn hình duyệt.
 */
export type JobCheck = "clean" | "warnings" | "has-menu";
export function checkJob(warnings: number, menuDishes: number): JobCheck {
  if (menuDishes > 0) return "has-menu";
  return warnings > 0 ? "warnings" : "clean";
}
