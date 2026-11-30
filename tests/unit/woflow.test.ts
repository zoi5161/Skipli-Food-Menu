import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseOptions } from "@/lib/ai/menu-vision";
import type { PublicMenu } from "@/lib/menu/public";
import { readWoflowMenu, type WoflowMenu } from "@/lib/menu/woflow";
import { availabilityFrom, stableUuid, toWoflow } from "@/lib/menu/woflow-export";

// File Woflow giả (quán "Lotus Tea House" không có thật), cùng cấu trúc file Woflow xuất ra.
const SAMPLE = JSON.parse(readFileSync("tests/fixtures/woflow-lotus-tea-house.json", "utf8")) as WoflowMenu;

describe("đọc file Woflow", () => {
  const r = readWoflowMenu(SAMPLE);
  it("danh mục, danh mục con, số món, mã menu", () => {
    expect(r.menuId).toBe(SAMPLE.id);
    expect(r.categories.map((c) => c.name)).toEqual(["Noodle Soups", "Milk Tea", "Milk Tea · Seasonal"]);
    expect(r.dishes).toBe(4);
  });
  it("nhóm cỡ → cỡ món (giá tuyệt đối, rẻ trước); nhóm khác → nhóm tùy chọn", () => {
    const pho = r.categories[0].items[0];
    expect(pho.priceCents).toBeNull();
    expect(pho.variants).toEqual([
      { name: "Regular", priceCents: 1695 },
      { name: "Large", priceCents: 1895 },
    ]);
    expect(pho.optionGroups).toEqual([{ name: "Substitute Protein", minSelect: 0, maxSelect: 1, choices: [{ name: "Chicken", priceCents: 0 }, { name: "Shrimp", priceCents: 0 }, { name: "Tofu", priceCents: 0 }] }]);
    const tea = r.categories[1].items[0];
    expect(tea.optionGroups.map((g) => [g.name, g.minSelect, g.maxSelect, g.choices.length])).toEqual([
      ["Topping Addition", 0, 3, 3],
      ["Preparation Choice", 1, 1, 2],
    ]);
  });
  it("giá chưa biết (price_unknown) → không giá", () => {
    expect(r.categories[0].items[1]).toMatchObject({ name: "Seasonal Soup", priceCents: null, variants: [] });
  });
  it("file không phải Woflow thì báo lỗi", () => {
    expect(() => readWoflowMenu({ categories: [] })).toThrow(/Woflow/);
  });
});

describe("xuất menu dạng Woflow", () => {
  const menu = {
    restaurant: { openingHours: null },
    categories: [
      {
        id: "cat1",
        name: "Noodle Soups",
        description: null,
        servingDays: [],
        servingFrom: null,
        servingUntil: null,
        items: [
          {
            id: "item1",
            name: "Lotus House Special Noodle Soup",
            description: "Beef broth",
            priceCents: 1695,
            variants: [
              { name: "Regular", priceCents: 1695 },
              { name: "Large", priceCents: 1895 },
            ],
            extras: [{ name: "Extra noodles", priceCents: 150 }],
            optionGroups: [{ name: "Substitute Protein", minSelect: 0, maxSelect: 1, choices: [{ name: "Chicken", priceCents: 0 }, { name: "Shrimp", priceCents: 0 }] }],
          },
          { id: "item2", name: "Seasonal Soup", description: null, priceCents: null, variants: [], extras: [], optionGroups: [] },
        ],
      },
      { id: "cat2", name: "Breakfast", description: null, servingDays: [6, 0], servingFrom: "08:00", servingUntil: "11:00", items: [{ id: "item3", name: "Egg Toast", description: null, priceCents: 600, variants: [], extras: [], optionGroups: [] }] },
    ],
  } as unknown as PublicMenu;
  const code = "9d5df48e-0822-485f-b4cb-6034c57e8485";
  const out = toWoflow(menu, code);

  it("cùng cấu trúc và tên trường với file Woflow thật", () => {
    const keys = (o: object) => Object.keys(o).sort();
    expect(keys(out)).toEqual(keys(SAMPLE));
    expect(keys(out.sections[0])).toEqual(keys(SAMPLE.sections[0]));
    expect(keys(out.sections[0].items[0])).toEqual(keys(SAMPLE.sections[0].items[0]));
    expect(keys(out.sections[0].items[0].child_modifiers[0])).toEqual(keys(SAMPLE.sections[0].items[0].child_modifiers[0]));
    expect(keys(out.sections[0].items[0].child_modifiers[0].child_items[0])).toEqual(keys(SAMPLE.sections[0].items[0].child_modifiers[0].child_items[0]));
    expect(keys(out.section_groups[0])).toEqual(keys(SAMPLE.section_groups[0]));
    expect(out.id).toBe(code);
  });

  it("cỡ → Size Choice cộng thêm, nhóm tùy chọn, extra; giá theo cent", () => {
    const soup = out.sections[0].items[0];
    expect(soup).toMatchObject({ name: "Lotus House Special Noodle Soup", price: 1695, price_unknown: false });
    expect(soup.child_modifiers.map((m) => [m.name, m.is_size, m.min_selection, m.max_selection, m.child_items.map((c) => [c.name, c.price])])).toEqual([
      ["Size Choice", true, 1, 1, [["Regular", 0], ["Large", 200]]],
      ["Substitute Protein", false, 0, 1, [["Chicken", 0], ["Shrimp", 0]]],
      ["Extras", false, 0, 1, [["Extra noodles", 150]]],
    ]);
    expect(out.sections[0].items[1]).toMatchObject({ price: null, price_unknown: true });
  });

  it("mã UUID cố định: xuất lại ra cùng mã", () => {
    expect(toWoflow(menu, code).sections[0].items[0].id).toBe(out.sections[0].items[0].id);
    expect(out.sections[0].items[0].id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(stableUuid("a", "b")).not.toBe(stableUuid("a", "c"));
  });

  it("nhóm giờ: cả menu (chưa nhập giờ = cả ngày) + danh mục có giờ riêng", () => {
    expect(out.section_groups.map((g) => [g.name, g.sections.length])).toEqual([
      ["Menu", 1],
      ["Breakfast", 1],
    ]);
    expect(out.section_groups[0].availability.monday).toEqual([{ start_at: 0, end_at: 1440 }]);
    expect(out.section_groups[1].availability.saturday).toEqual([{ start_at: 480, end_at: 660 }]);
    expect(out.section_groups[1].availability.monday).toEqual([]);
  });

  it("đọc lại file vừa xuất ra đúng menu ban đầu", () => {
    const back = readWoflowMenu(JSON.parse(JSON.stringify(out)));
    expect(back.categories[0].items[0].variants).toEqual([
      { name: "Regular", priceCents: 1695 },
      { name: "Large", priceCents: 1895 },
    ]);
    expect(back.categories[0].items[0].optionGroups.map((g) => g.name)).toEqual(["Substitute Protein", "Extras"]);
  });
});

describe("giờ mở cửa qua nửa đêm", () => {
  it("phần sau nửa đêm tính cho ngày hôm sau", () => {
    const a = availabilityFrom([{ day: 5, from: "18:00", until: "02:00" }]); // thứ Sáu
    expect(a.friday).toEqual([{ start_at: 1080, end_at: 1440 }]);
    expect(a.saturday).toEqual([{ start_at: 0, end_at: 120 }]);
  });
});

describe("AI đọc nhóm tùy chọn", () => {
  it("giữ nhóm hợp lệ, sửa min/max sai, bỏ trùng", () => {
    expect(
      parseOptions([
        { name: "Toppings", min: 0, max: 99, choices: [{ name: "Boba", price: 1 }, { name: "Jelly", price: "$1.00" }, "Pudding", { name: "boba", price: 1 }] },
        { name: "Hot or iced", min: 5, max: 1, choices: ["Hot", "Iced"] },
        { name: "toppings", min: 0, max: 1, choices: ["X"] },
        { name: "", choices: ["X"] },
        { name: "Empty", choices: [] },
      ]),
    ).toEqual([
      { name: "Toppings", minSelect: 0, maxSelect: 3, choices: [{ name: "Boba", priceCents: 100 }, { name: "Jelly", priceCents: 100 }, { name: "Pudding", priceCents: 0 }] },
      { name: "Hot or iced", minSelect: 1, maxSelect: 1, choices: [{ name: "Hot", priceCents: 0 }, { name: "Iced", priceCents: 0 }] },
    ]);
  });
});
