import "server-only";
import { createHash } from "node:crypto";
import type { WeekHours } from "./hours";
import type { PublicMenu } from "./public";
import type { WoflowAvailability, WoflowDay, WoflowItem, WoflowMenu, WoflowModifier, WoflowSection, WoflowSectionGroup } from "./woflow";

// Menu của app → JSON đúng dạng Woflow (GET /api/menus/<mã>?format=woflow), để Skipli Now đọc như menu Woflow.
// Mã (id) của danh mục, món, nhóm, lựa chọn là UUID tính cố định từ mã menu + id trong app:
// xuất lại nhiều lần vẫn ra cùng mã, nên Skipli Now nhận ra đúng món cũ.

/** UUID dạng v5 (SHA-1) từ một chuỗi: luôn ra cùng kết quả với cùng đầu vào. */
export function stableUuid(namespace: string, name: string): string {
  const h = createHash("sha1").update(`${namespace}:${name}`).digest();
  h[6] = (h[6] & 0x0f) | 0x50;
  h[8] = (h[8] & 0x3f) | 0x80;
  const x = h.subarray(0, 16).toString("hex");
  return `${x.slice(0, 8)}-${x.slice(8, 12)}-${x.slice(12, 16)}-${x.slice(16, 20)}-${x.slice(20)}`;
}

const DAYS: WoflowDay[] = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"]; // 0 = Chủ nhật, như app
const minutes = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
};

/** Khung giờ mỗi ngày (phút tính từ 0 giờ). Qua nửa đêm thì phần sau nửa đêm tính cho ngày hôm sau. */
export function availabilityFrom(days: { day: number; from: string; until: string }[]): WoflowAvailability {
  const out: WoflowAvailability = Object.fromEntries(DAYS.map((d) => [d, []]));
  for (const { day, from, until } of days) {
    const start = minutes(from);
    const end = minutes(until);
    if (end > start) out[DAYS[day]]!.push({ start_at: start, end_at: end });
    else {
      out[DAYS[day]]!.push({ start_at: start, end_at: 1440 });
      if (end > 0) out[DAYS[(day + 1) % 7]]!.push({ start_at: 0, end_at: end });
    }
  }
  // Thứ tự ngày giống file Woflow (thứ Hai trước)
  return Object.fromEntries(["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"].map((d) => [d, out[d as WoflowDay]!.sort((a, b) => a.start_at - b.start_at)]));
}

const ALL_DAY = [0, 1, 2, 3, 4, 5, 6].map((day) => ({ day, from: "00:00", until: "24:00" }));
function hoursOf(h: WeekHours | null) {
  if (!h) return ALL_DAY; // chưa nhập giờ mở cửa: cả ngày
  return h.flatMap((d, day) => (d.closed ? [] : [{ day, from: d.from, until: d.until }]));
}

const item = (id: string, name: string, price: number | null, description: string | null, mods: WoflowModifier[], child = false): WoflowItem => ({
  id,
  name,
  price,
  price_unknown: child ? null : price === null,
  description,
  number: null,
  tags: [],
  __typename: "Item",
  child_modifiers: mods,
  field_translations: [],
});

export function toWoflow(menu: PublicMenu, menuCode: string): WoflowMenu {
  const u = (kind: string, id: string) => stableUuid(menuCode, `${kind}:${id}`);
  const sections: WoflowSection[] = menu.categories.map((c) => ({
    id: u("section", c.id),
    name: c.name,
    description: c.description,
    items: c.items.map((it) => {
      const mods: WoflowModifier[] = [];
      // Cỡ → nhóm "Size Choice": giá món = cỡ rẻ nhất, mỗi cỡ cộng thêm phần chênh lệch
      const sizes = it.variants.length >= 2 ? it.variants : [];
      const base = sizes.length ? Math.min(...sizes.map((v) => v.priceCents)) : it.variants.length === 1 ? it.variants[0].priceCents : it.priceCents;
      if (sizes.length) {
        mods.push({
          id: u("size", it.id),
          name: "Size Choice",
          description: null,
          max_selection: 1,
          min_selection: 1,
          __typename: "Modifier",
          is_size: true,
          child_items: sizes.map((v) => item(u("size-choice", `${it.id}:${v.name}`), v.name, v.priceCents - base!, null, [], true)),
        });
      }
      for (const [gi, g] of it.optionGroups.entries()) {
        mods.push({
          id: u("group", `${it.id}:${gi}:${g.name}`),
          name: g.name,
          description: null,
          max_selection: g.maxSelect,
          min_selection: g.minSelect,
          __typename: "Modifier",
          is_size: false,
          child_items: g.choices.map((ch) => item(u("choice", `${it.id}:${gi}:${ch.name}`), ch.name, ch.priceCents, null, [], true)),
        });
      }
      // Extra của quán gắn với món → nhóm "Extras" không bắt buộc
      if (it.extras.length) {
        mods.push({
          id: u("extras", it.id),
          name: "Extras",
          description: null,
          max_selection: it.extras.length,
          min_selection: 0,
          __typename: "Modifier",
          is_size: false,
          child_items: it.extras.map((x) => item(u("extra", `${it.id}:${x.name}`), x.name, x.priceCents, null, [], true)),
        });
      }
      return item(u("item", it.id), it.name, base ?? null, it.description, mods);
    }),
    __typename: "Section",
    child_sections: [],
  }));

  // Nhóm giờ: cả menu theo giờ mở cửa; danh mục có giờ phục vụ riêng (ví dụ bữa sáng) thành nhóm riêng
  const ref = (id: string) => ({ id, __typename: "Section" as const });
  const general = menu.categories.filter((c) => !c.servingFrom || !c.servingUntil);
  const groups: WoflowSectionGroup[] = [];
  if (general.length) {
    groups.push({ id: u("group-menu", "menu"), name: "Menu", availability: availabilityFrom(hoursOf(menu.restaurant.openingHours)), __typename: "SectionGroup", sections: general.map((c) => ref(u("section", c.id))) });
  }
  for (const c of menu.categories.filter((x) => x.servingFrom && x.servingUntil)) {
    const days = c.servingDays.length ? c.servingDays : [0, 1, 2, 3, 4, 5, 6];
    groups.push({
      id: u("group-section", c.id),
      name: c.name,
      availability: availabilityFrom(days.map((day) => ({ day, from: c.servingFrom!, until: c.servingUntil! }))),
      __typename: "SectionGroup",
      sections: [ref(u("section", c.id))],
    });
  }
  return { id: menuCode, __typename: "Menu", sections, section_groups: groups };
}
