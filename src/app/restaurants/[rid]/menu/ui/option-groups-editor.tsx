"use client";

import { Button, cx, inputClass } from "@/components/ui";
import { MAX_OPTION_CHOICES, MAX_OPTION_GROUPS, centsToInput, optionGroupProblem, parsePriceInput, selectionLabel, type OptionGroupValue } from "@/lib/menu/format";

// Ô sửa "Option groups" trong hộp thoại món: mỗi nhóm có tên, số lựa chọn tối thiểu / tối đa,
// và các lựa chọn kèm giá cộng thêm (để trống = $0). Ví dụ "Substitute protein": chọn 0–1, Chicken / Shrimp / Tofu.

export type DraftChoice = { key: string; name: string; price: string };
export type DraftGroup = { key: string; name: string; minSelect: number; maxSelect: number; choices: DraftChoice[] };

let seq = 0;
const k = () => `og${seq++}`;

export const toDraftGroups = (groups: OptionGroupValue[]): DraftGroup[] =>
  groups.map((g) => ({ key: k(), name: g.name, minSelect: g.minSelect, maxSelect: g.maxSelect, choices: g.choices.map((c) => ({ key: k(), name: c.name, price: c.priceCents ? centsToInput(c.priceCents) : "" })) }));

/** Bản nháp → dữ liệu gửi lên máy chủ, hoặc lỗi đầu tiên gặp. */
export function draftGroupsValue(groups: DraftGroup[]): { value: OptionGroupValue[]; problem: string | null } {
  const value: OptionGroupValue[] = [];
  for (const g of groups) {
    const choices = g.choices.map((c) => ({ name: c.name, price: parsePriceInput(c.price) }));
    const bad = choices.find((c) => !c.price.ok);
    if (bad) return { value: [], problem: `“${g.name || "Option group"}”: prices look like 1 or 1.50` };
    const v = { name: g.name, minSelect: g.minSelect, maxSelect: g.maxSelect, choices: choices.map((c) => ({ name: c.name, priceCents: c.price.ok ? (c.price.cents ?? 0) : 0 })) };
    const problem = optionGroupProblem(v);
    if (problem) return { value: [], problem };
    value.push(v);
  }
  return { value, problem: null };
}

export function OptionGroupsEditor({ groups, onChange, currency }: { groups: DraftGroup[]; onChange: (g: DraftGroup[]) => void; currency: string }) {
  const edit = (gk: string, patch: Partial<DraftGroup>) => onChange(groups.map((g) => (g.key === gk ? { ...g, ...patch } : g)));
  const editChoice = (g: DraftGroup, ck: string, patch: Partial<DraftChoice>) => edit(g.key, { choices: g.choices.map((c) => (c.key === ck ? { ...c, ...patch } : c)) });
  const symbol = currency === "USD" ? "$" : currency;

  return (
    <div className="space-y-3">
      {groups.map((g) => {
        const label = g.name.trim() || "this group";
        return (
          <section key={g.key} className="space-y-2 rounded-2xl border border-neutral-200 p-3" aria-label={`Option group ${g.name || "(new)"}`}>
            <div className="flex gap-2">
              <input aria-label="Option group name" className={cx(inputClass, "font-medium")} value={g.name} onChange={(e) => edit(g.key, { name: e.target.value })} placeholder="e.g. Choose a protein" maxLength={60} />
              <Button variant="danger" onClick={() => onChange(groups.filter((x) => x.key !== g.key))} aria-label={`Remove ${label}`}>
                Remove
              </Button>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-sm text-neutral-600">
              <label className="flex items-center gap-1.5">
                Guests choose at least
                <input
                  type="number"
                  min={0}
                  max={g.choices.length || 1}
                  aria-label={`Minimum choices for ${label}`}
                  value={g.minSelect}
                  onChange={(e) => edit(g.key, { minSelect: Math.max(0, Number(e.target.value) || 0) })}
                  className="w-16 rounded-lg border border-neutral-300 px-2 py-1 text-right"
                />
              </label>
              <label className="flex items-center gap-1.5">
                and at most
                <input
                  type="number"
                  min={1}
                  max={g.choices.length || 1}
                  aria-label={`Maximum choices for ${label}`}
                  value={g.maxSelect}
                  onChange={(e) => edit(g.key, { maxSelect: Math.max(1, Number(e.target.value) || 1) })}
                  className="w-16 rounded-lg border border-neutral-300 px-2 py-1 text-right"
                />
              </label>
              <span className="text-xs text-neutral-500">({selectionLabel(g.minSelect, g.maxSelect)})</span>
            </div>
            <ul className="space-y-1.5">
              {g.choices.map((c) => (
                <li key={c.key} className="flex items-center gap-2">
                  <input aria-label={`Choice name in ${label}`} className={cx(inputClass, "py-1.5")} value={c.name} onChange={(e) => editChoice(g, c.key, { name: e.target.value })} placeholder="Choice" maxLength={80} />
                  <div className="relative w-28 shrink-0">
                    <span className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-xs text-neutral-400">+{symbol}</span>
                    <input
                      aria-label={`Extra price for ${c.name || "choice"}`}
                      className={cx(inputClass, "py-1.5 pl-8 text-right tabular-nums", !parsePriceInput(c.price).ok && "border-red-400")}
                      value={c.price}
                      onChange={(e) => editChoice(g, c.key, { price: e.target.value })}
                      inputMode="decimal"
                      placeholder="0.00"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => edit(g.key, { choices: g.choices.filter((x) => x.key !== c.key) })}
                    aria-label={`Remove ${c.name || "choice"}`}
                    className="rounded-full p-1.5 text-neutral-400 hover:bg-neutral-100 hover:text-red-600"
                  >
                    ✕
                  </button>
                </li>
              ))}
            </ul>
            {g.choices.length < MAX_OPTION_CHOICES && (
              <button type="button" onClick={() => edit(g.key, { choices: [...g.choices, { key: k(), name: "", price: "" }] })} className="text-sm font-semibold text-brand">
                + Add choice
              </button>
            )}
          </section>
        );
      })}
      {groups.length < MAX_OPTION_GROUPS && (
        <Button
          variant="secondary"
          onClick={() =>
            onChange([
              ...groups,
              {
                key: k(),
                name: "",
                minSelect: 0,
                maxSelect: 1,
                choices: [
                  { key: k(), name: "", price: "" },
                  { key: k(), name: "", price: "" },
                ],
              },
            ])
          }
        >
          + Add option group
        </Button>
      )}
    </div>
  );
}
