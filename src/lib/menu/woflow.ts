// Định dạng menu của Woflow (dịch vụ làm menu số Skipli đang dùng). Skipli Now nhận menu theo đúng dạng này
// ("Enter Woflow Menu Id"). File này: kiểu dữ liệu + đọc file JSON Woflow thành danh sách món để xem lại và nhập vào app.
// Phần tạo JSON Woflow từ menu của app nằm ở woflow-export.ts (chạy trên máy chủ).
// Dùng được ở trình duyệt (nút Upload menu nhận file .json).

export type WoflowItem = {
  id: string;
  name: string;
  price: number | null; // cent; ở lựa chọn con là giá cộng thêm
  price_unknown: boolean | null;
  description: string | null;
  number: string | null;
  tags: unknown[];
  __typename: "Item";
  child_modifiers: WoflowModifier[];
  field_translations: unknown[];
};
export type WoflowModifier = {
  id: string;
  name: string;
  description: string | null;
  max_selection: number;
  min_selection: number;
  __typename: "Modifier";
  is_size: boolean;
  child_items: WoflowItem[];
};
export type WoflowSection = { id: string; name: string; description: string | null; items: WoflowItem[]; __typename: "Section"; child_sections: WoflowSection[] };
export type WoflowDay = "monday" | "tuesday" | "wednesday" | "thursday" | "friday" | "saturday" | "sunday";
export type WoflowAvailability = Partial<Record<WoflowDay, { start_at: number; end_at: number }[]>>;
export type WoflowSectionGroup = { id: string; name: string; availability: WoflowAvailability; __typename: "SectionGroup"; sections: { id: string; __typename: "Section" }[] };
export type WoflowMenu = { id: string; __typename: "Menu"; sections: WoflowSection[]; section_groups: WoflowSectionGroup[] };

// ── Đọc file Woflow → món để xem lại (cùng dạng kết quả AI đọc menu) ──

type ReadGroup = { name: string; minSelect: number; maxSelect: number; choices: { name: string; priceCents: number }[] };
type ReadItem = { name: string; description: string | null; priceCents: number | null; variants: { name: string; priceCents: number }[]; optionGroups: ReadGroup[] };
export type WoflowReadResult = { categories: { name: string; items: ReadItem[] }[]; menuId: string | null; dishes: number };

export function isWoflowMenu(data: unknown): data is WoflowMenu {
  const d = data as Partial<WoflowMenu> | null;
  return Boolean(d && typeof d === "object" && Array.isArray(d.sections) && (d.__typename === "Menu" || d.sections.some((s) => (s as Partial<WoflowSection>)?.__typename === "Section")));
}

const cents = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? Math.round(v) : null);
const text = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");

/**
 * Menu Woflow → danh mục + món của app.
 * - Nhóm "is_size" (Size Choice) → các cỡ của món, giá mỗi cỡ = giá món + giá cộng thêm của cỡ.
 * - Nhóm khác → nhóm tùy chọn (giữ min / max và giá cộng thêm).
 * - Danh mục con (child_sections) được đưa ra ngoài, tên ghép "Cha · Con".
 */
export function readWoflowMenu(data: unknown): WoflowReadResult {
  if (!isWoflowMenu(data)) throw new Error("This isn't a Woflow menu file");
  const categories: WoflowReadResult["categories"] = [];
  let dishes = 0;
  const walk = (section: WoflowSection, prefix: string) => {
    const name = [prefix, text(section.name, 60)].filter(Boolean).join(" · ").slice(0, 60) || "Menu";
    const items: ReadItem[] = [];
    for (const it of Array.isArray(section.items) ? section.items : []) {
      const itemName = text(it?.name, 120);
      if (!itemName) continue;
      const base = it.price_unknown ? null : cents(it.price);
      let variants: ReadItem["variants"] = [];
      const optionGroups: ReadGroup[] = [];
      for (const m of Array.isArray(it.child_modifiers) ? it.child_modifiers : []) {
        const choices = (Array.isArray(m?.child_items) ? m.child_items : [])
          .map((c) => ({ name: text(c?.name, 80), priceCents: cents(c?.price) ?? 0 }))
          .filter((c, i, all) => c.name && all.findIndex((x) => x.name.toLowerCase() === c.name.toLowerCase()) === i)
          .slice(0, 30);
        if (!choices.length) continue;
        if (m.is_size && !variants.length && choices.length >= 2) {
          // Cỡ rẻ nhất trước (Regular trước Large), giá tuyệt đối
          variants = choices.map((c) => ({ name: c.name.slice(0, 30), priceCents: (base ?? 0) + c.priceCents })).sort((a, b) => a.priceCents - b.priceCents);
          continue;
        }
        const groupName = text(m.name, 60) || "Options";
        if (optionGroups.some((g) => g.name.toLowerCase() === groupName.toLowerCase())) continue;
        const max = Math.min(Math.max(1, Math.floor(Number(m.max_selection) || 1)), choices.length);
        optionGroups.push({ name: groupName, minSelect: Math.min(Math.max(0, Math.floor(Number(m.min_selection) || 0)), max), maxSelect: max, choices });
        if (optionGroups.length >= 10) break;
      }
      items.push({ name: itemName, description: text(it.description, 500) || null, priceCents: variants.length ? null : base, variants, optionGroups });
      dishes++;
    }
    if (items.length) categories.push({ name, items });
    for (const child of Array.isArray(section.child_sections) ? section.child_sections : []) walk(child, name);
  };
  for (const s of data.sections) walk(s, "");
  return { categories, menuId: typeof data.id === "string" ? data.id : null, dishes };
}
