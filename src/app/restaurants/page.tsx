import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { CopyButton } from "@/components/copy-button";
import { PageLoading } from "@/components/page-loading";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { isStaff, restaurantScope } from "@/lib/restaurant";
import { restaurantPath } from "@/lib/restaurant-path";
import { isStaffEmail } from "@/lib/staff";
import { listWhere, readListParams } from "@/lib/studio/list";
import { AddRestaurantForm } from "./add-restaurant-form";

export const metadata: Metadata = { title: "Restaurants · Skipli Menu" };

const PAGE_SIZE = 200;
// Nhãn "Owner changed N prices": đổi giá do chủ quán (không phải nhân viên) trong bấy nhiêu ngày gần đây
const OWNER_CHANGE_DAYS = 7;

/** Số lần chủ quán tự đổi giá gần đây, theo quán (để nhân viên biết mà kiểm tra). */
async function ownerPriceChanges(restaurantIds: string[]): Promise<Map<string, number>> {
  if (restaurantIds.length === 0) return new Map();
  const rows = await db.priceChange.groupBy({
    by: ["restaurantId", "byEmail"],
    where: { restaurantId: { in: restaurantIds }, createdAt: { gte: new Date(Date.now() - OWNER_CHANGE_DAYS * 86_400_000) } },
    _count: { _all: true },
  });
  const out = new Map<string, number>();
  for (const r of rows) if (r.byEmail && !isStaffEmail(r.byEmail)) out.set(r.restaurantId, (out.get(r.restaurantId) ?? 0) + r._count._all);
  return out;
}

// Danh sách nhà hàng trong Studio: tìm theo tên/thành phố, xem quán nào đã có menu, chép mã menu cho Skipli Now.
async function RestaurantList({ searchParams }: { searchParams: PageProps<"/restaurants">["searchParams"] }) {
  const [user, sp] = await Promise.all([requireUser(), searchParams]);
  const staff = isStaff(user);
  const { q, filter } = readListParams(sp);
  const scope = restaurantScope(user);
  const where = listWhere(scope, q, filter);
  const [restaurants, total, all, toReview, noMenu, live] = await Promise.all([
    db.restaurant.findMany({
      where,
      orderBy: [{ updatedAt: "desc" }],
      take: PAGE_SIZE,
      select: { id: true, name: true, city: true, region: true, isPublished: true, menuCode: true, updatedAt: true, _count: { select: { items: true, menuJobs: { where: { status: "READY" } } } } },
    }),
    db.restaurant.count({ where }),
    db.restaurant.count({ where: scope }),
    db.restaurant.count({ where: { ...scope, menuJobs: { some: { status: "READY" } } } }),
    db.restaurant.count({ where: { ...scope, items: { none: {} } } }),
    db.restaurant.count({ where: { ...scope, isPublished: true } }),
  ]);
  const ownerChanges = staff ? await ownerPriceChanges(restaurants.map((r) => r.id)) : new Map<string, number>();
  // Chủ một quán (không phải nhân viên): vào thẳng quán của mình
  if (!staff && all === 1 && !q && filter === "all") redirect(restaurantPath(restaurants[0].id));
  if (!staff && all === 0) redirect("/onboarding");

  // Ô số liệu ở đầu trang, bấm để lọc
  const tabs = [
    { key: "all", label: "All restaurants", count: all, tone: "text-neutral-900" },
    { key: "review", label: "To review", count: toReview, tone: "text-amber-700" },
    { key: "no-menu", label: "No menu yet", count: noMenu, tone: "text-neutral-500" },
    { key: "live", label: "Live", count: live, tone: "text-green-700" },
  ];
  const href = (f: string) => {
    const p = new URLSearchParams({ ...(q ? { q } : {}), ...(f !== "all" ? { filter: f } : {}) }).toString();
    return p ? `/restaurants?${p}` : "/restaurants";
  };

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">Restaurants</h1>
          <p className="mt-1 text-neutral-600">
            Open a restaurant to upload its menu, then copy its menu ID for Skipli Now.
          </p>
        </div>
        {staff && (
          <div className="flex gap-2">
            <Link href="/restaurants/bulk" className="rounded-full bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-dark">
              Bulk upload
            </Link>
            <Link href="/restaurants/import" className="rounded-full border border-neutral-300 bg-white px-4 py-2 text-sm font-semibold hover:bg-neutral-50">
              Import CSV
            </Link>
            <a
              href={`/restaurants/export${href(filter).replace("/restaurants", "")}`}
              download
              title="Download these restaurants with their menu IDs, for Skipli Now"
              className="rounded-full border border-neutral-300 bg-white px-4 py-2 text-sm font-semibold hover:bg-neutral-50"
            >
              Export CSV
            </a>
          </div>
        )}
      </div>

      <nav aria-label="Filter" className="grid grid-cols-4 gap-2 sm:gap-3">
        {tabs.map((t) => (
          <Link
            key={t.key}
            href={href(t.key)}
            aria-current={t.key === filter ? "page" : undefined}
            className={`rounded-xl border bg-white px-2.5 py-2 transition hover:border-brand/50 hover:shadow-sm sm:rounded-2xl sm:px-4 sm:py-3 ${t.key === filter ? "border-brand ring-2 ring-brand/15" : "border-neutral-200"}`}
          >
            <span className={`block text-xl font-semibold tabular-nums sm:text-2xl ${t.tone}`}>{t.count}</span>
            <span className="block text-xs leading-tight text-neutral-600 sm:text-sm">{t.label}</span>
          </Link>
        ))}
      </nav>

      {staff && <AddRestaurantForm />}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <form className="flex flex-1 gap-2" role="search">
          {filter !== "all" && <input type="hidden" name="filter" value={filter} />}
          <label htmlFor="q" className="sr-only">
            Search restaurants
          </label>
          <input
            id="q"
            name="q"
            defaultValue={q}
            placeholder="Search by name or city"
            className="w-full rounded-full border border-neutral-300 bg-white px-4 py-2 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/20"
          />
          <button type="submit" className="rounded-full bg-neutral-900 px-4 py-2 text-sm font-semibold text-white">
            Search
          </button>
        </form>
      </div>

      {restaurants.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-neutral-300 bg-white p-8 text-center text-neutral-600">
          {q || filter !== "all" ? "No restaurant matches." : "No restaurants yet. Add one above, or import a CSV file."}
        </div>
      ) : (
        <ul className="divide-y divide-neutral-100 overflow-hidden rounded-2xl border border-neutral-200 bg-white">
          {restaurants.map((r) => {
            const place = [r.city, r.region].filter(Boolean).join(", ");
            const dishes = r._count.items;
            return (
              <li key={r.id} className="flex flex-col gap-2 px-4 py-3 transition hover:bg-neutral-50 sm:flex-row sm:items-center sm:gap-4">
                <div className="min-w-0 flex-1">
                  <Link href={restaurantPath(r.id)} className="font-semibold hover:text-brand hover:underline">
                    {r.name}
                  </Link>
                  <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-neutral-500">
                    <span>{place || "No city"}</span>
                    <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${dishes ? "bg-neutral-100 text-neutral-600" : "bg-amber-50 text-amber-800"}`}>
                      {dishes ? `${dishes} ${dishes === 1 ? "dish" : "dishes"}` : "No menu yet"}
                    </span>
                    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ${r.isPublished ? "bg-green-50 text-green-700" : "bg-neutral-100 text-neutral-500"}`}>
                      <span className={`h-1.5 w-1.5 rounded-full ${r.isPublished ? "bg-green-600" : "bg-neutral-400"}`} aria-hidden />
                      {r.isPublished ? "Live" : "Off"}
                    </span>
                    {r._count.menuJobs > 0 && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800">Upload ready to review</span>}
                    {ownerChanges.has(r.id) && (
                      <Link
                        href={restaurantPath(r.id, "menu", { tab: "history" })}
                        title={`Changed by the owner in the last ${OWNER_CHANGE_DAYS} days`}
                        className="rounded-full bg-violet-50 px-2 py-0.5 text-xs font-semibold text-violet-700 hover:bg-violet-100"
                      >
                        Owner changed {ownerChanges.get(r.id)} {ownerChanges.get(r.id) === 1 ? "price" : "prices"}
                      </Link>
                    )}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <code className="hidden rounded-lg bg-neutral-100 px-2 py-1 text-xs text-neutral-600 lg:inline" title="Menu ID for Skipli Now">
                    {r.menuCode}
                  </code>
                  <CopyButton text={r.menuCode} label="Copy menu ID" ariaLabel={`Copy menu ID of ${r.name}`} />
                  {r._count.menuJobs > 0 ? (
                    <Link href={restaurantPath(r.id, "menu")} className="rounded-full bg-amber-600 px-3.5 py-1 text-xs font-semibold whitespace-nowrap text-white hover:bg-amber-700">
                      Review upload
                    </Link>
                  ) : (
                    <Link href={restaurantPath(r.id, "menu")} className="rounded-full bg-brand px-3.5 py-1 text-xs font-semibold whitespace-nowrap text-white hover:bg-brand-dark">
                      {dishes ? "Edit menu" : "Upload menu"}
                    </Link>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {total > restaurants.length && <p className="text-sm text-neutral-500">Showing the {restaurants.length} most recently updated. Search to find others.</p>}
    </div>
  );
}

export default function RestaurantsPage(props: PageProps<"/restaurants">) {
  return (
    <main className="flex-1 px-4 py-6 sm:px-8 sm:py-8">
      <Suspense fallback={<PageLoading label="Loading restaurants…" width="max-w-5xl" blocks={["h-9 w-56", "h-20", "h-96"]} />}>
        <RestaurantList searchParams={props.searchParams} />
      </Suspense>
    </main>
  );
}
