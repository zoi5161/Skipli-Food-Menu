import { describe, expect, it } from "vitest";
import { menuPriceDiff, priceDiff } from "@/lib/menu/price-log";
import type { MenuDoc } from "@/lib/menu/history";

const dish = (priceCents: number | null, variants: [string, number][] = []) => ({ name: "Latte", priceCents, variants: variants.map(([name, p]) => ({ name, priceCents: p })) });

describe("nhật ký đổi giá: so một món", () => {
  it("giá chính: đổi, không đổi, thêm, bỏ giá", () => {
    expect(priceDiff(dish(450), dish(475))).toEqual([{ sizeName: null, oldCents: 450, newCents: 475 }]);
    expect(priceDiff(dish(450), dish(450))).toEqual([]);
    expect(priceDiff(dish(null), dish(500))).toEqual([{ sizeName: null, oldCents: null, newCents: 500 }]);
    expect(priceDiff(dish(500), dish(null))).toEqual([{ sizeName: null, oldCents: 500, newCents: null }]);
  });

  it("có cỡ: so theo tên cỡ (không phân biệt hoa thường), cỡ mới và cỡ bị bỏ", () => {
    const before = dish(1350, [["Regular", 1350], ["Large", 1550]]);
    const after = dish(1350, [["regular", 1350], ["Large", 1650], ["XL", 1800]]);
    expect(priceDiff(before, after)).toEqual([
      { sizeName: "Large", oldCents: 1550, newCents: 1650 },
      { sizeName: "XL", oldCents: null, newCents: 1800 },
    ]);
    expect(priceDiff(after, dish(1350, [["Regular", 1350], ["Large", 1650]]))).toEqual([{ sizeName: "XL", oldCents: 1800, newCents: null }]);
    // giá chính của món có cỡ (= giá thấp nhất) không tính riêng
    expect(priceDiff(dish(1350, [["S", 1350], ["L", 1550]]), dish(1300, [["S", 1350], ["L", 1550]]))).toEqual([]);
  });

  it("chuyển một giá ↔ có cỡ", () => {
    expect(priceDiff(dish(500), dish(500, [["S", 500], ["L", 650]]))).toEqual([
      { sizeName: null, oldCents: 500, newCents: null },
      { sizeName: "S", oldCents: null, newCents: 500 },
      { sizeName: "L", oldCents: null, newCents: 650 },
    ]);
    expect(priceDiff(dish(500, [["S", 500], ["L", 650]]), dish(600))).toEqual([
      { sizeName: "S", oldCents: 500, newCents: null },
      { sizeName: "L", oldCents: 650, newCents: null },
      { sizeName: null, oldCents: null, newCents: 600 },
    ]);
  });
});

describe("nhật ký đổi giá: so hai bản menu", () => {
  const doc = (items: { name: string; priceCents: number | null }[]): MenuDoc => ({ version: 1, categories: [{ name: "Drinks", items: items.map((i) => ({ ...i, description: null, variants: [] })) }] });
  it("chỉ món có ở cả hai bản (khớp tên), bỏ qua món mới và món bị xóa", () => {
    const before = doc([{ name: "Latte", priceCents: 450 }, { name: "Mocha", priceCents: 500 }, { name: "Tea", priceCents: 300 }]);
    const after = doc([{ name: "latte ", priceCents: 475 }, { name: "Mocha", priceCents: 500 }, { name: "Cold Brew", priceCents: 525 }]);
    expect(menuPriceDiff(before, after)).toEqual([{ itemName: "latte ", deltas: [{ sizeName: null, oldCents: 450, newCents: 475 }] }]);
  });
});
