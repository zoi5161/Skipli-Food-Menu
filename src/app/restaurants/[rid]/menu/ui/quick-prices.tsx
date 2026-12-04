"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useMemo, useOptimistic, useState, useTransition } from "react";
import { ToastProvider, Toggle, cx, useToast } from "@/components/ui";
import { centsToInput } from "@/lib/menu/format";
import { dishKey } from "@/lib/menu/compare";
import type { MenuData, MenuItemRow } from "@/lib/menu/types";
import { restaurantPath } from "@/lib/restaurant-path";
import { setItemFlags, setItemPrice, setSizePrice } from "../actions";

// Màn hình gọn cho chủ quán (mở Menu là thấy): chỉ tên món, ô giá (từng cỡ) và công tắc "Sold out".
// Chữ và ô bấm to cho điện thoại. Sửa món đầy đủ (ảnh, mô tả, nhãn...) thì bấm "Full menu editor".
export function QuickPrices({ data }: { data: MenuData }) {
  const { rid } = useParams<{ rid: string }>();
  const [q, setQ] = useState("");
  const currency = data.restaurant.currency;
  const sections = useMemo(() => {
    const k = dishKey(q);
    return data.categories
      .map((c) => ({ category: c, items: data.items.filter((i) => i.categoryId === c.id && (!k || dishKey(i.name).includes(k))) }))
      .filter((s) => s.items.length > 0);
  }, [data, q]);

  return (
    <ToastProvider>
      <div className="mx-auto max-w-2xl space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-3xl font-semibold tracking-tight">Prices</h1>
            <p className="mt-1 text-neutral-600">Type a new price and press Enter. Your online menu and Skipli Now update right away.</p>
          </div>
          <Link href={restaurantPath(rid, "menu")} className="rounded-full border border-neutral-300 bg-white px-4 py-2 text-sm font-semibold hover:bg-neutral-50">
            Full menu editor
          </Link>
        </div>

        <label className="block">
          <span className="sr-only">Find a dish</span>
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={`Find a dish (${data.items.length})`}
            className="w-full rounded-full border border-neutral-300 bg-white px-4 py-2.5 text-base outline-none focus:border-brand focus:ring-2 focus:ring-brand/20"
          />
        </label>

        {sections.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-neutral-300 bg-white p-6 text-center text-neutral-600">No dish matches “{q}”.</p>
        ) : (
          sections.map(({ category, items }) => (
            <section key={category.id} aria-label={category.name} className="overflow-hidden rounded-2xl border border-neutral-200 bg-white">
              <h2 className="border-b border-neutral-100 bg-neutral-50 px-4 py-2 text-sm font-semibold tracking-wide text-neutral-600 uppercase">{category.name}</h2>
              <ul className="divide-y divide-neutral-100">
                {items.map((item) => (
                  <QuickRow key={item.id} item={item} currency={currency} />
                ))}
              </ul>
            </section>
          ))
        )}
      </div>
    </ToastProvider>
  );
}

function QuickRow({ item, currency }: { item: MenuItemRow; currency: string }) {
  const [soldOut, setSoldOut] = useOptimistic(item.isSoldOut);
  const [, startTransition] = useTransition();
  const toast = useToast();

  function toggleSoldOut(v: boolean) {
    startTransition(async () => {
      setSoldOut(v);
      const r = await setItemFlags(item.id, { isSoldOut: v }).catch(() => ({ ok: false as const, error: "Could not save" }));
      if (!r.ok) toast(r.error, "error");
      else toast(v ? `${item.name}: sold out` : `${item.name}: back on the menu`);
    });
  }

  return (
    <li className={cx("flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center", !item.isVisible && "opacity-60")}>
      <div className="min-w-0 flex-1">
        <p className="text-base font-medium">{item.name}</p>
        {!item.isVisible && <p className="text-xs text-neutral-500">Hidden from guests</p>}
      </div>
      <div className="flex flex-wrap items-center gap-3">
        {item.variants.length > 0 ? (
          item.variants.map((v) => (
            <PriceBox
              key={`${v.name}-${v.priceCents}`}
              label={`Price of ${item.name} ${v.name}`}
              prefix={v.name}
              cents={v.priceCents}
              currency={currency}
              save={(value) => setSizePrice(item.id, v.name, value)}
              saved={`${item.name} ${v.name}: price saved`}
            />
          ))
        ) : (
          <PriceBox key={item.priceCents ?? "none"} label={`Price of ${item.name}`} cents={item.priceCents} currency={currency} save={(value) => setItemPrice(item.id, value)} saved={`${item.name}: price saved`} />
        )}
        <label className="ml-auto flex items-center gap-2 text-sm text-neutral-600 sm:ml-0">
          <span className="whitespace-nowrap">Sold out</span>
          <Toggle checked={soldOut} onChange={toggleSoldOut} label={`Sold out: ${item.name}`} tone="amber" />
        </label>
      </div>
    </li>
  );
}

/** Ô giá: gõ giá mới rồi Enter hoặc chạm ra ngoài là lưu; Esc trả lại giá cũ. */
function PriceBox({
  label,
  prefix,
  cents,
  currency,
  save,
  saved,
}: {
  label: string;
  prefix?: string;
  cents: number | null;
  currency: string;
  save: (value: string) => Promise<{ ok: true } | { ok: false; error: string }>;
  saved: string;
}) {
  const original = centsToInput(cents);
  const [value, setValue] = useState(original);
  const [pending, startTransition] = useTransition();
  const toast = useToast();

  function commit() {
    if (value.trim() === original) return;
    startTransition(async () => {
      const r = await save(value).catch(() => ({ ok: false as const, error: "Could not save" }));
      if (r.ok) toast(saved);
      else {
        toast(r.error, "error");
        setValue(original);
      }
    });
  }

  return (
    <label className="flex items-center gap-2">
      {prefix && <span className="text-sm text-neutral-500">{prefix}</span>}
      <span className="relative">
        <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-neutral-400">{currency === "USD" ? "$" : currency}</span>
        <input
          aria-label={label}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === "Enter") (e.target as HTMLInputElement).blur();
            if (e.key === "Escape") setValue(original);
          }}
          inputMode="decimal"
          placeholder="—"
          disabled={pending}
          className="w-28 rounded-xl border border-neutral-300 bg-white py-2.5 pr-3 pl-7 text-right text-base tabular-nums outline-none focus:border-brand focus:ring-2 focus:ring-brand/20 disabled:opacity-60"
        />
      </span>
    </label>
  );
}
