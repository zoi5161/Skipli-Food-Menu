import { NextResponse, type NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { isStaff } from "@/lib/restaurant";
import { publicSiteUrl } from "@/lib/site-url";
import { csvRow, listWhere, readListParams } from "@/lib/studio/list";

// GET /restaurants/export?q=&filter=  → file CSV các quán (đúng bộ lọc đang xem), kèm mã menu cho Skipli Now.
// Chỉ nhân viên. Cột name, address, city, state, zip, phone giống file Import CSV, nên nhập lại được.
export async function GET(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user || !isStaff(user)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const { q, filter } = readListParams(Object.fromEntries(request.nextUrl.searchParams));
  const rows = await db.restaurant.findMany({
    where: listWhere({}, q, filter),
    orderBy: { name: "asc" },
    take: 10_000,
    select: {
      name: true, slug: true, addressLine: true, city: true, region: true, postalCode: true, phone: true,
      menuCode: true, isPublished: true, updatedAt: true, _count: { select: { items: true } },
    },
  });
  const site = publicSiteUrl();
  const lines = [
    csvRow(["name", "address", "city", "state", "zip", "phone", "menu_id", "dishes", "page", "menu_link", "menu_data", "updated"]),
    ...rows.map((r) =>
      csvRow([
        r.name, r.addressLine, r.city, r.region, r.postalCode, r.phone, r.menuCode, r._count.items,
        r.isPublished ? "live" : "off", `${site}/@${r.slug}`, `${site}/api/menus/${r.menuCode}`, r.updatedAt.toISOString().slice(0, 10),
      ]),
    ),
  ];
  const day = new Date().toISOString().slice(0, 10);
  // BOM để Excel đọc đúng chữ có dấu (Café, Phở)
  return new NextResponse("﻿" + lines.join("\r\n") + "\r\n", {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="skipli-restaurants-${day}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
