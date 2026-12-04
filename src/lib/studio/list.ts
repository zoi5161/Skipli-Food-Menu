// Bộ lọc danh sách quán trong Studio (ô tìm kiếm + 4 ô số liệu). Dùng chung cho trang danh sách và file CSV xuất ra.
import type { Prisma } from "@/generated/prisma/client";

export type ListFilter = "all" | "review" | "no-menu" | "live";

export function readListParams(sp: Record<string, string | string[] | undefined>): { q: string; filter: ListFilter } {
  const q = typeof sp.q === "string" ? sp.q.trim().slice(0, 80) : "";
  const filter: ListFilter = sp.filter === "no-menu" || sp.filter === "live" || sp.filter === "review" ? sp.filter : "all";
  return { q, filter };
}

export function listWhere(scope: Prisma.RestaurantWhereInput, q: string, filter: ListFilter): Prisma.RestaurantWhereInput {
  return {
    ...scope,
    ...(q ? { OR: [{ name: { contains: q, mode: "insensitive" } }, { city: { contains: q, mode: "insensitive" } }] } : {}),
    ...(filter === "no-menu" ? { items: { none: {} } } : filter === "live" ? { isPublished: true } : filter === "review" ? { menuJobs: { some: { status: "READY" } } } : {}),
  };
}

/** Một ô CSV: bọc ngoặc kép khi cần; chặn ô bắt đầu bằng = + - @ (Excel hiểu là công thức). */
export function csvCell(v: string | number | null | undefined): string {
  let s = v === null || v === undefined ? "" : String(v);
  // Số điện thoại "+1 212-555-0100" chỉ có số: không nguy hiểm, giữ nguyên
  if (/^[=+\-@\t\r]/.test(s) && !/^[+-]?[\d\s().-]+$/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export const csvRow = (cells: (string | number | null | undefined)[]) => cells.map(csvCell).join(",");
