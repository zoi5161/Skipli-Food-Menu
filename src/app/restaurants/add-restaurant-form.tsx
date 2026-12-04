"use client";

import Link from "next/link";
import { useActionState, useEffect, useId, useRef, useState } from "react";
import { restaurantPath } from "@/lib/restaurant-path";
import { cx, inputClass } from "@/components/ui";
import type { Place, PlaceDetails } from "@/lib/places/osm";
import { addRestaurant, type AddRestaurantState } from "./actions";

const MIN_CHARS = 3;
const placeLine = (p: Pick<Place, "addressLine" | "city" | "region" | "postalCode">) =>
  [p.addressLine, p.city, [p.region, p.postalCode].filter(Boolean).join(" ")].filter(Boolean).join(", ");

/**
 * Thêm một quán nhanh. Gõ tên thì gợi ý quán thật (OpenStreetMap, xem /api/places):
 * chọn một quán thì tự điền tên, thành phố, bang, và gửi kèm địa chỉ, số điện thoại, website, múi giờ.
 * Không chọn gợi ý vẫn thêm được như thường. Muốn thêm nhiều quán thì dùng Import CSV.
 */
export function AddRestaurantForm() {
  const [state, action, pending] = useActionState<AddRestaurantState, FormData>(addRestaurant, {});
  const [name, setName] = useState("");
  const [city, setCity] = useState("");
  const [region, setRegion] = useState("");
  const [place, setPlace] = useState<Place | null>(null);
  const [details, setDetails] = useState<PlaceDetails | null>(null);
  const [suggestions, setSuggestions] = useState<Place[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [searching, setSearching] = useState(false);
  const listId = useId();
  const nameRef = useRef<HTMLInputElement>(null);

  // Tìm khi ngừng gõ 250 ms; đã chọn một quán thì thôi tìm
  const query = [name.trim(), city.trim()].filter(Boolean).join(" ");
  useEffect(() => {
    if (place || name.trim().length < MIN_CHARS) return;
    const ctl = new AbortController();
    const t = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await fetch(`/api/places?q=${encodeURIComponent(query)}`, { signal: ctl.signal });
        const data = (await res.json()) as { places?: Place[] };
        setSuggestions(data.places ?? []);
        setActive(-1);
      } catch {
        // mạng lỗi hoặc đang gõ tiếp: bỏ qua, ô nhập vẫn dùng bình thường
      } finally {
        if (!ctl.signal.aborted) setSearching(false);
      }
    }, 250);
    return () => {
      clearTimeout(t);
      ctl.abort();
    };
  }, [query, name, place]);

  function choose(p: Place) {
    setPlace(p);
    setDetails(null);
    setName(p.name);
    setCity(p.city ?? "");
    setRegion(p.region ?? "");
    setOpen(false);
    fetch(`/api/places?ref=${p.ref}`)
      .then((r) => r.json())
      .then((d: { details?: PlaceDetails }) => setDetails(d.details ?? null))
      .catch(() => {});
  }

  function clearPlace() {
    setPlace(null);
    setDetails(null);
    nameRef.current?.focus();
  }

  // Ô nhập là ô có kiểm soát (state ở trên), nên gửi lỗi (ví dụ quán trùng) vẫn giữ nguyên những gì đã gõ
  const showList = open && !place && name.trim().length >= MIN_CHARS && suggestions.length > 0;

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (!showList) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((i) => (i + 1) % suggestions.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => (i <= 0 ? suggestions.length - 1 : i - 1));
    } else if (e.key === "Enter" && active >= 0) {
      e.preventDefault();
      choose(suggestions[active]);
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  }

  const hidden = place
    ? { addressLine: place.addressLine, postalCode: place.postalCode, timeZone: place.timeZone, googleMapsUrl: place.googleMapsUrl, phone: details?.phone, website: details?.website }
    : {};

  return (
    <form action={action} className="rounded-2xl border border-neutral-200 bg-white p-4" aria-label="Add a restaurant">
      <p className="text-sm font-semibold">Add a restaurant</p>
      {/* Điện thoại: tên quán một hàng, thành phố · bang · nút Add một hàng */}
      <div className="mt-2 grid grid-cols-[minmax(0,1fr)_4.5rem_auto] gap-2 sm:flex sm:flex-row">
        <div className="relative col-span-3 sm:flex-[2]">
          <label className="sr-only" htmlFor="new-name">
            Restaurant name
          </label>
          <input
            ref={nameRef}
            id="new-name"
            name="name"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              setOpen(true);
              if (place) setPlace(null); // sửa tên sau khi chọn: không còn là quán đã chọn
            }}
            onFocus={() => setOpen(true)}
            onBlur={() => setOpen(false)}
            onKeyDown={onKeyDown}
            required
            minLength={2}
            maxLength={80}
            placeholder="Restaurant name"
            autoComplete="off"
            role="combobox"
            aria-autocomplete="list"
            aria-expanded={showList}
            aria-controls={listId}
            aria-activedescendant={showList && active >= 0 ? `${listId}-${active}` : undefined}
            className={`${inputClass} w-full`}
          />
          {searching && !place && name.trim().length >= MIN_CHARS && (
            <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs text-neutral-400" aria-hidden>
              Searching…
            </span>
          )}
          {showList && (
            <div className="absolute top-full right-0 left-0 z-20 mt-1 overflow-hidden rounded-xl border border-neutral-200 bg-white shadow-lg">
              <ul id={listId} role="listbox" aria-label="Restaurant suggestions" className="max-h-80 overflow-y-auto py-1">
                {suggestions.map((s, i) => (
                  <li
                    key={s.ref}
                    id={`${listId}-${i}`}
                    role="option"
                    aria-selected={i === active}
                    onMouseDown={(e) => e.preventDefault()} // giữ ô nhập không mất focus trước khi chọn
                    onClick={() => choose(s)}
                    onMouseEnter={() => setActive(i)}
                    className={cx("cursor-pointer px-3 py-2", i === active ? "bg-brand-soft" : "hover:bg-neutral-50")}
                  >
                    <p className="text-sm font-semibold">{s.name}</p>
                    <p className="truncate text-xs text-neutral-500">{placeLine(s) || "No address"}</p>
                  </li>
                ))}
              </ul>
              <p className="border-t border-neutral-100 px-3 py-1.5 text-[11px] text-neutral-400">
                Suggestions ©{" "}
                <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer" className="underline" onMouseDown={(e) => e.preventDefault()}>
                  OpenStreetMap
                </a>{" "}
                contributors · not listed? Just type the name.
              </p>
            </div>
          )}
        </div>
        <label className="sr-only" htmlFor="new-city">
          City
        </label>
        <input id="new-city" name="city" value={city} onChange={(e) => setCity(e.target.value)} maxLength={60} placeholder="City (optional)" className={`${inputClass} min-w-0 sm:flex-1`} />
        <label className="sr-only" htmlFor="new-state">
          State
        </label>
        <input id="new-state" name="region" value={region} onChange={(e) => setRegion(e.target.value)} maxLength={40} placeholder="State" className={`${inputClass} min-w-0 sm:w-24`} />
        {Object.entries(hidden).map(([k, v]) => (v ? <input key={k} type="hidden" name={k} value={v} /> : null))}
        <button type="submit" disabled={pending} className="rounded-full bg-brand px-5 py-2.5 text-sm font-semibold whitespace-nowrap text-white hover:bg-brand-dark disabled:opacity-60">
          {pending ? "Adding…" : "Add"}
        </button>
      </div>
      {place && (
        <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-neutral-600" data-testid="chosen-place">
          <span aria-hidden>📍</span>
          <span>{placeLine(place) || "No address on the map"}</span>
          {details?.phone && <span className="text-neutral-400">· {details.phone}</span>}
          <button type="button" onClick={clearPlace} className="text-xs font-semibold text-neutral-500 underline hover:text-neutral-800">
            Not this one
          </button>
        </p>
      )}
      {state.existing ? (
        <div role="alert" className="mt-3 flex flex-col gap-2 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900 sm:flex-row sm:items-center">
          <p className="flex-1">
            <span className="font-semibold">{state.existing.name}</span>
            {state.existing.place && ` (${state.existing.place})`} is already in Studio.
          </p>
          <div className="flex gap-2">
            <Link href={restaurantPath(state.existing.id, "menu")} className="rounded-full bg-amber-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-amber-700">
              Open it
            </Link>
            <button type="submit" name="force" value="1" disabled={pending} className="rounded-full border border-amber-300 bg-white px-3.5 py-1.5 text-xs font-semibold hover:bg-amber-100">
              Add anyway
            </button>
          </div>
        </div>
      ) : (
        state.error && (
          <p role="alert" className="mt-2 text-sm text-red-600">
            {state.error}
          </p>
        )
      )}
    </form>
  );
}
