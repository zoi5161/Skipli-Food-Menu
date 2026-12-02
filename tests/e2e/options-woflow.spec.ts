import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { query } from "./db";
import { expectToast, signIn } from "./helpers";

// Nhóm tùy chọn của món (Woflow: "modifier") và chuyển qua lại với định dạng Woflow.
const staffEmail = () => `e2e-staff-${Date.now()}-${Math.floor(Math.random() * 1e6)}@staff.example.com`;
const tag = () => Math.random().toString(36).slice(2, 7);
const WOFLOW = readFileSync("tests/fixtures/woflow-lotus-tea-house.json"); // quán giả

async function addRestaurant(page: Page, name: string) {
  await page.goto("/restaurants");
  const form = page.getByRole("form", { name: "Add a restaurant" });
  await form.getByPlaceholder("Restaurant name").fill(name);
  await form.getByRole("button", { name: "Add" }).click();
  await expect(page).toHaveURL(/\/restaurants\/[^/]+\/menu$/, { timeout: 15_000 });
  await page.waitForLoadState("networkidle");
  return new URL(page.url()).pathname.split("/")[2];
}

test("nhập file Woflow: xem lại nhóm tùy chọn, lưu; xuất lại dạng Woflow đúng giá và nhóm", async ({ page }) => {
  await signIn(page, staffEmail());
  const id = await addRestaurant(page, `Lotus Tea ${tag()}`);

  // Menu trống: chọn file ngay ở khung kéo thả, hộp thoại mở và đọc luôn
  await expect(page.getByText("Drop the menu file here")).toBeVisible();
  await page.getByLabel("Menu file", { exact: true }).setInputFiles({ name: "catalog.json", mimeType: "application/json", buffer: WOFLOW });
  const review = page.getByRole("dialog", { name: "Check the dishes before adding" });
  await expect(review.getByText("We read 4 dishes in 3 categories.")).toBeVisible();
  const tea = review.getByRole("list", { name: "Options of Taro Milk Tea" });
  await expect(tea).toContainText("Topping Addition · Optional · up to 3 · 3 choices");
  await expect(tea).toContainText("Preparation Choice · Choose 1 · 2 choices");
  // Bỏ một nhóm trước khi lưu
  await tea.getByRole("button", { name: "Remove Preparation Choice from Taro Milk Tea" }).click();
  await review.getByRole("button", { name: "Add 4 dishes" }).click();
  await expectToast(page, "Added 4 dishes and 3 new categories");
  // Món chưa có giá được nhắc ngay trong danh sách món
  await expect(page.getByRole("button", { name: /Seasonal Soup/ }).getByText("No price")).toBeVisible();

  const groups = await query<{ item: string; name: string; minSelect: number; maxSelect: number; choices: string }>(
    `select i.name as item, g.name, g."minSelect", g."maxSelect", string_agg(c.name || ':' || c."priceCents", ',' order by c.position) as choices
       from "OptionGroup" g join "MenuItem" i on i.id = g."itemId" join "OptionChoice" c on c."groupId" = g.id
      where i."restaurantId" = $1 group by i.name, g.id order by i.name, g.position`,
    [id],
  );
  expect(groups).toEqual([
    { item: "Lotus House Special Noodle Soup", name: "Substitute Protein", minSelect: 0, maxSelect: 1, choices: "Chicken:0,Shrimp:0,Tofu:0" },
    { item: "Taro Milk Tea", name: "Topping Addition", minSelect: 0, maxSelect: 3, choices: "Tapioca Pearls:100,Grass Jelly:100,Egg Pudding:125" },
  ]);

  // Xuất lại dạng Woflow theo mã menu
  const [{ menuCode }] = await query<{ menuCode: string }>(`select "menuCode"::text from "Restaurant" where id = $1`, [id]);
  const out = await (await page.request.get(`/api/menus/${menuCode}?format=woflow`)).json();
  expect(out.id).toBe(menuCode);
  const taro = out.sections.flatMap((s: { items: unknown[] }) => s.items).find((i: { name: string }) => i.name === "Taro Milk Tea");
  expect(taro.price).toBe(575);
  expect(taro.child_modifiers.map((m: { name: string; is_size: boolean; child_items: { name: string; price: number }[] }) => [m.name, m.is_size, m.child_items.map((c) => `${c.name}:${c.price}`)])).toEqual([
    ["Size Choice", true, ["Small:0", "Large:75"]],
    ["Topping Addition", false, ["Tapioca Pearls:100", "Grass Jelly:100", "Egg Pudding:125"]],
  ]);
});

test("thêm nhóm tùy chọn khi sửa món; khách thấy trong chi tiết món", async ({ page, browser }) => {
  await signIn(page, staffEmail());
  const id = await addRestaurant(page, `Options Diner ${tag()}`);
  await page.getByRole("button", { name: "Add a category" }).first().click();
  await page.getByRole("dialog").getByLabel("Name *").fill("Bowls");
  await page.getByRole("dialog").getByRole("button", { name: "Add category" }).click();
  await page.getByRole("button", { name: "Add an item", exact: true }).click();
  const d = page.getByRole("dialog");
  await d.getByLabel("Name *").fill("Rice Bowl");
  await d.getByLabel(/Price/).first().fill("12");
  await d.getByRole("button", { name: "+ Add option group" }).click();
  const g = d.getByRole("region", { name: /Option group/ });
  await g.getByLabel("Option group name").fill("Choose a protein");
  await g.getByLabel("Minimum choices for Choose a protein").fill("1");
  const names = g.getByLabel("Choice name in Choose a protein");
  await names.nth(0).fill("Chicken");
  await names.nth(1).fill("Shrimp");
  await g.getByLabel("Extra price for Shrimp").fill("2");
  // min > max thì chặn lưu
  await g.getByLabel("Maximum choices for Choose a protein").fill("5");
  await expect(d.getByText("“Choose a protein”: guests can't pick more than 2")).toBeVisible();
  await expect(d.getByRole("button", { name: "Add item" })).toBeDisabled();
  await g.getByLabel("Maximum choices for Choose a protein").fill("1");
  await d.getByRole("button", { name: "Add item" }).click();
  await expectToast(page, "Item added");

  // Bật trang và xem như khách
  const [{ slug }] = await query<{ slug: string }>(`select slug from "Restaurant" where id = $1`, [id]);
  await query(`update "Restaurant" set "isPublished" = true where id = $1`, [id]);
  await page.goto(`/restaurants/${id}`); // lưu đệm trang khách được xóa khi lưu; bật trang bằng database nên mở trang để chắc chắn
  const guest = await (await browser.newContext()).newPage();
  await guest.goto(`/@${slug}`);
  await guest.getByRole("button", { name: /Rice Bowl/ }).first().click();
  const group = guest.getByRole("group", { name: "Choose a protein" });
  await expect(group).toContainText("Choose 1");
  await expect(group).toContainText("Shrimp");
  await expect(group).toContainText("+$2.00");
});
