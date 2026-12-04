import type { Metadata } from "next";
import { Suspense } from "react";
import { PageLoading } from "@/components/page-loading";
import { db } from "@/lib/db";
import { loadMenu } from "@/lib/menu/load";
import { isStaff, requireRestaurant } from "@/lib/restaurant";
import { MENU_TABS, type MenuTab } from "./tabs";
import { MenuEditor } from "./ui/menu-editor";
import { QuickPrices } from "./ui/quick-prices";
import type { ReadResult } from "./ui/scan-menu";

const PRICE_LOG_ROWS = 200;

export const metadata: Metadata = { title: "Menu · Skipli Menu" };

async function MenuContent({ searchParams }: { searchParams: PageProps<"/restaurants/[rid]/menu">["searchParams"] }) {
  const [{ restaurant, user }, params] = await Promise.all([requireRestaurant(), searchParams]);
  const owner = !isStaff(user);
  const tab = (MENU_TABS as readonly string[]).includes(String(params.tab)) ? (params.tab as MenuTab) : "items";
  const reviewId = typeof params.review === "string" ? params.review : null;
  // Màn hình sửa giá gọn (?view=quick): mục Menu của chủ quán mở thẳng vào đây
  if (params.view === "quick") {
    const data = await loadMenu(restaurant);
    if (data.items.length > 0) return <QuickPrices data={data} />;
  }
  const [data, snapshots, priceRows, readyJobs] = await Promise.all([
    loadMenu(restaurant),
    tab === "history"
      ? db.menuSnapshot.findMany({
          where: { restaurantId: restaurant.id },
          orderBy: { createdAt: "desc" },
          select: { id: true, createdAt: true, note: true, itemCount: true, categoryCount: true, createdByEmail: true },
        })
      : [],
    tab === "history"
      ? db.priceChange.findMany({ where: { restaurantId: restaurant.id }, orderBy: { createdAt: "desc" }, take: PRICE_LOG_ROWS })
      : [],
    // File ở trang Bulk upload đã được AI đọc xong, chờ duyệt
    db.menuJob.findMany({
      where: { restaurantId: restaurant.id, status: "READY" },
      orderBy: { createdAt: "asc" },
      select: { id: true, fileName: true, mime: true, dishes: true, result: true },
    }),
  ]);
  // Giờ theo múi giờ của quán, ví dụ "Nov 26, 9:41 AM"
  const fmt = new Intl.DateTimeFormat("en-US", { timeZone: restaurant.timeZone, month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" });
  const history = snapshots.map((s) => ({ id: s.id, when: fmt.format(s.createdAt), note: s.note, itemCount: s.itemCount, categoryCount: s.categoryCount, by: s.createdByEmail }));
  const prices = priceRows.map((p) => ({ id: p.id, when: fmt.format(p.createdAt), item: p.itemName, size: p.sizeName, oldCents: p.oldCents, newCents: p.newCents, source: p.source, by: p.byEmail }));
  const ready = readyJobs.map((j) => ({ id: j.id, fileName: j.fileName, dishes: j.dishes }));
  const open = readyJobs.find((j) => j.id === reviewId);
  const review = open ? { id: open.id, fileName: open.fileName, mime: open.mime, result: open.result as unknown as ReadResult } : null;
  return <MenuEditor data={data} tab={tab} history={history} prices={prices} readyJobs={ready} review={review} owner={owner} />;
}

export default function MenuPage(props: PageProps<"/restaurants/[rid]/menu">) {
  return (
    <Suspense fallback={<PageLoading label="Loading your menu…" />}>
      <MenuContent searchParams={props.searchParams} />
    </Suspense>
  );
}
