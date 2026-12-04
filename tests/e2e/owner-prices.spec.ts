import { expect, test, type Page } from "@playwright/test";
import { query } from "./db";
import { expectToast, signIn, uniqueEmail } from "./helpers";

// Mời chủ quán tự sửa giá, nhật ký đổi giá (tab History), xem file gốc khi duyệt món.

const staffEmail = () => `e2e-staff-${Date.now()}-${Math.floor(Math.random() * 1e6)}@staff.example.com`;
const tag = () => Math.random().toString(36).slice(2, 7);

async function restaurantWithDish(page: Page, name: string) {
  await page.goto("/restaurants");
  const form = page.getByRole("form", { name: "Add a restaurant" });
  await form.getByPlaceholder("Restaurant name").fill(name);
  await form.getByRole("button", { name: "Add" }).click();
  await expect(page).toHaveURL(/\/menu$/);
  const rid = new URL(page.url()).pathname.split("/")[2];
  await page.getByRole("button", { name: "Add a category" }).last().click();
  await page.getByRole("dialog").getByLabel("Name *").fill("Drinks");
  await page.getByRole("dialog").getByRole("button", { name: "Add category" }).click();
  await expectToast(page, "Category added");
  await page.getByRole("button", { name: "Add an item", exact: true }).click();
  const d = page.getByRole("dialog");
  await d.getByLabel("Name *").fill("Latte");
  await d.getByLabel(/Price/).first().fill("4.50");
  await d.getByRole("button", { name: "Add item" }).click();
  await expect(page.getByLabel("Price of Latte")).toHaveValue("4.50");
  return rid;
}

test("nhật ký đổi giá: sửa nhanh và sửa trong hộp thoại đều được ghi, có người đổi", async ({ page }) => {
  const staff = staffEmail();
  await signIn(page, staff);
  const rid = await restaurantWithDish(page, `Price Log Cafe ${tag()}`);

  // Thêm món mới không tính là đổi giá
  await page.goto(`/restaurants/${rid}/menu?tab=history`);
  await expect(page.getByText("No price changes yet.")).toBeVisible();

  await page.goto(`/restaurants/${rid}/menu`);
  const price = page.getByLabel("Price of Latte");
  await price.fill("4.75");
  await price.press("Enter");
  await expectToast(page, "Latte: price saved");

  // Sửa trong hộp thoại: chuyển sang có cỡ
  await page.getByRole("button", { name: /Edit Latte/ }).click();
  const d = page.getByRole("dialog");
  await d.getByRole("switch", { name: "Has sizes" }).click();
  await d.getByLabel("Size 1 name").fill("Small");
  await d.getByLabel("Size 1 price").fill("4.75");
  await d.getByLabel("Size 2 name").fill("Large");
  await d.getByLabel("Size 2 price").fill("5.50");
  await d.getByRole("button", { name: "Save" }).click();
  await expect(d).toBeHidden();
  await expect(page.getByText("2 sizes")).toBeVisible();

  await page.goto(`/restaurants/${rid}/menu?tab=history`);
  const log = page.getByRole("list", { name: "Price changes" });
  await expect(log.getByRole("listitem")).toHaveCount(4);
  const quick = log.getByRole("listitem").filter({ hasText: "Quick edit" });
  await expect(quick).toContainText("$4.50");
  await expect(quick).toContainText("$4.75");
  await expect(quick).toContainText(staff);
  await expect(log.getByRole("listitem").filter({ hasText: "Large" })).toContainText("$5.50");
  await expect(log.getByRole("listitem").filter({ hasText: "Edited dish" }).first()).toBeVisible();
  const rows = await query<{ source: string }>(`select source from "PriceChange" where "restaurantId" = $1`, [rid]);
  expect(rows.map((r) => r.source).sort()).toEqual(["edit", "edit", "edit", "quick"]);
});

test("mời chủ quán: chủ quán chỉ thấy quán mình, sửa giá được ghi tên; nhân viên gỡ quyền", async ({ page, browser }) => {
  await signIn(page, staffEmail());
  const name = `Owner Diner ${tag()}`;
  const rid = await restaurantWithDish(page, name);
  await page.goto(`/restaurants/${rid}`);
  const card = page.getByRole("region", { name: "Restaurant owner" });
  // Email nhân viên Skipli không được mời làm chủ quán
  await card.getByLabel("Owner email").fill("someone@staff.example.com");
  await card.getByRole("button", { name: "Invite owner" }).click();
  await expect(card.getByRole("alert")).toContainText("Skipli team email");

  const owner = uniqueEmail("owner");
  await card.getByLabel("Owner email").fill(owner);
  await card.getByRole("button", { name: "Invite owner" }).click();
  await expect(card.getByRole("status")).toContainText(`Invite sent to ${owner}`);
  await expect(card.getByTestId("owner-email")).toHaveText(owner);

  // Chủ quán đăng nhập: vào thẳng quán mình, không thấy mã menu / Bulk upload / Import CSV
  const ctx = await browser.newContext();
  const o = await ctx.newPage();
  await o.goto(`/login?email=${encodeURIComponent(owner)}`);
  await expect(o.getByLabel("Email")).toHaveValue(owner); // link trong email mời điền sẵn email
  await signIn(o, owner);
  await o.goto("/restaurants");
  await expect(o).toHaveURL(new RegExp(`/restaurants/${rid}$`));
  await expect(o.getByText(name).first()).toBeVisible();
  await expect(o.getByRole("heading", { name: "Menu ID for Skipli Now" })).toHaveCount(0);
  await expect(o.getByRole("region", { name: "Restaurant owner" })).toHaveCount(0);
  await expect(o.getByRole("link", { name: "Bulk upload" })).toHaveCount(0);
  await expect(o.getByRole("link", { name: "← All restaurants" })).toHaveCount(0); // chỉ có một quán
  // Đã đăng nhập mà mở trang đăng nhập: vào thẳng quán
  await o.goto("/login");
  await expect(o).toHaveURL(new RegExp(`/restaurants/${rid}$`));

  // Bấm Menu: màn hình sửa giá gọn
  await o.getByRole("link", { name: "Menu", exact: true }).first().click();
  await expect(o).toHaveURL(/\/menu\?view=quick$/);
  await expect(o.getByRole("heading", { name: "Prices" })).toBeVisible();
  const price = o.getByLabel("Price of Latte");
  await price.fill("5.25");
  await price.press("Enter");
  await expectToast(o, "Latte: price saved");
  await o.getByRole("switch", { name: "Sold out: Latte" }).click();
  await expectToast(o, "Latte: sold out");

  // Trình sửa đầy đủ: không có AI gợi ý nhãn, không tải menu mới (menu đã có); máy chủ cũng chặn
  await o.getByRole("link", { name: "Full menu editor" }).click();
  await expect(o.getByRole("button", { name: "Add an item", exact: true })).toBeVisible();
  await expect(o.getByRole("button", { name: /Upload/ })).toHaveCount(0);
  await expect(o.getByRole("button", { name: /tags/i })).toHaveCount(0);
  const read = await o.request.post(`/restaurants/${rid}/menu/read`, { multipart: { photo: { name: "m.png", mimeType: "image/png", buffer: Buffer.from("x") } } });
  expect(read.status()).toBe(403);

  // Nhân viên thấy chủ quán đã đổi giá: nhãn trong danh sách quán, và trong History
  await page.goto(`/restaurants?q=${encodeURIComponent(name)}`);
  await page.getByRole("link", { name: "Owner changed 1 price" }).click();
  await expect(page).toHaveURL(/tab=history/);
  await expect(page.getByRole("list", { name: "Price changes" }).getByRole("listitem").first()).toContainText(owner);

  // Gỡ quyền: chủ quán không vào được quán nữa
  await page.goto(`/restaurants/${rid}`);
  await card.getByRole("button", { name: "Remove access" }).click();
  await card.getByRole("button", { name: "Remove", exact: true }).click();
  await expect(card.getByRole("status")).toContainText("Owner access removed");
  await o.goto(`/restaurants/${rid}/menu`);
  await expect(o.getByText("We couldn’t find that page")).toBeVisible();
  await ctx.close();
});

test("duyệt món: file gốc hiện cạnh danh sách (máy tính), bấm để xem (điện thoại)", async ({ page }, info) => {
  await signIn(page, staffEmail());
  await page.goto("/restaurants");
  const form = page.getByRole("form", { name: "Add a restaurant" });
  await form.getByPlaceholder("Restaurant name").fill(`Source View ${tag()}`);
  await form.getByRole("button", { name: "Add" }).click();
  await expect(page).toHaveURL(/\/menu$/);
  await page.waitForLoadState("networkidle");
  await page.route("**/menu/read", (route) =>
    route.fulfill({ json: { engine: "gemini", categories: [{ name: "Drinks", items: [{ name: "Latte", description: null, priceCents: 450, variants: [] }] }] } }),
  );
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAACgAAAAeCAIAAADRv8uKAAAAQklEQVR4nO3NMQEAIBADsad2UIB7pLFSA9elMZB1z54ERdZpDBKZ/RpjxFWuMUZc5RpjxFWuMUZc5RpjxFWuMSYWP+NWAWDiCd0LAAAAAElFTkSuQmCC", "base64");
  await page.getByLabel("Menu file", { exact: true }).setInputFiles({ name: "paper-menu.png", mimeType: "image/png", buffer: png });
  const review = page.getByRole("dialog", { name: "Check the dishes before adding" });
  const pane = review.getByRole("region", { name: "Original menu file" });
  const img = pane.getByRole("img", { name: "Original file: paper-menu.png" });
  if (info.project.name === "mobile") {
    await expect(img).toBeHidden();
    await pane.getByRole("button", { name: "Show original file" }).click();
  }
  await expect(img).toBeVisible();
  await expect(review.getByLabel("Dish name")).toHaveValue("Latte");
});

test("chủ quán sửa giá từng cỡ ở màn hình sửa giá gọn", async ({ page, browser }) => {
  await signIn(page, staffEmail());
  const rid = await restaurantWithDish(page, `Size Shop ${tag()}`);
  await page.getByRole("button", { name: /Edit Latte/ }).click();
  const d = page.getByRole("dialog");
  await d.getByRole("switch", { name: "Has sizes" }).click();
  await d.getByLabel("Size 1 name").fill("Small");
  await d.getByLabel("Size 1 price").fill("4.50");
  await d.getByLabel("Size 2 name").fill("Large");
  await d.getByLabel("Size 2 price").fill("5.50");
  await d.getByRole("button", { name: "Save" }).click();
  await expect(d).toBeHidden();
  // Nhân viên cũng mở được màn hình gọn (?view=quick)
  await page.goto(`/restaurants/${rid}/menu?view=quick`);
  const large = page.getByLabel("Price of Latte Large");
  await expect(large).toHaveValue("5.50");
  await large.fill("6");
  await large.press("Enter");
  await expectToast(page, "Latte Large: price saved");
  const rows = await query<{ name: string; priceCents: number }>(`select v.name, v."priceCents" from "ItemVariant" v join "MenuItem" i on i.id = v."itemId" where i."restaurantId" = $1 order by v.position`, [rid]);
  expect(rows).toEqual([{ name: "Small", priceCents: 450 }, { name: "Large", priceCents: 600 }]);
  const [log] = await query<{ sizeName: string; oldCents: number; newCents: number; source: string }>(`select "sizeName", "oldCents", "newCents", source from "PriceChange" where "restaurantId" = $1 and source = 'quick'`, [rid]);
  expect(log).toEqual({ sizeName: "Large", oldCents: 550, newCents: 600, source: "quick" });
  // Giá sai: báo lỗi, giữ giá cũ
  await page.getByLabel("Price of Latte Small").fill("abc");
  await page.getByLabel("Price of Latte Small").press("Enter");
  await expect(page.getByLabel("Price of Latte Small")).toHaveValue("4.50");
  void browser;
});
