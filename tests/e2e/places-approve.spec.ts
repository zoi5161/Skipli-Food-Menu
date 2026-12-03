import { expect, test, type Page } from "@playwright/test";
import { query } from "./db";
import { signIn, uniqueEmail } from "./helpers";

// Gợi ý quán khi gõ tên (OpenStreetMap, giả lập ở đây để không gọi mạng) và "Approve all" ở Bulk upload.

const staffEmail = () => `e2e-staff-${Date.now()}-${Math.floor(Math.random() * 1e6)}@staff.example.com`;
const tag = () => Math.random().toString(36).slice(2, 7);

test("gõ tên quán: hiện gợi ý, chọn bằng phím thì tự điền thành phố, bang, địa chỉ, số điện thoại", async ({ page }) => {
  await signIn(page, staffEmail());
  const t = tag();
  const name = `Copper Kettle Diner ${t}`;
  const places = [
    { ref: "N111", name: `Copper Kettle Cafe ${t}`, addressLine: "12 Elm Street", city: "Portland", region: "OR", postalCode: "97201", timeZone: "America/Los_Angeles", googleMapsUrl: "https://www.google.com/maps/search/?api=1&query=a" },
    { ref: "N222", name, addressLine: "400 Fake Avenue", city: "Austin", region: "TX", postalCode: "78701", timeZone: "America/Chicago", googleMapsUrl: "https://www.google.com/maps/search/?api=1&query=Copper%20Kettle" },
  ];
  let searched = "";
  await page.route("**/api/places?q=*", (route) => {
    searched = new URL(route.request().url()).searchParams.get("q") ?? "";
    return route.fulfill({ json: { places } });
  });
  await page.route("**/api/places?ref=*", (route) => route.fulfill({ json: { details: { phone: "(512) 555-0142", website: "https://copper-kettle.example.com" } } }));

  await page.goto("/restaurants");
  await page.waitForLoadState("networkidle");
  const form = page.getByRole("form", { name: "Add a restaurant" });
  const input = form.getByRole("combobox", { name: "Restaurant name" });
  await input.pressSequentially("Copper Ket");
  const list = page.getByRole("listbox", { name: "Restaurant suggestions" });
  await expect(list.getByRole("option")).toHaveCount(2);
  expect(searched).toBe("Copper Ket");
  await expect(list.getByRole("option").nth(1)).toContainText("400 Fake Avenue, Austin, TX 78701");
  await expect(page.getByText("OpenStreetMap")).toBeVisible();

  await input.press("ArrowDown");
  await input.press("ArrowDown");
  await input.press("Enter");
  await expect(list).toBeHidden();
  await expect(input).toHaveValue(name);
  await expect(form.getByPlaceholder("City (optional)")).toHaveValue("Austin");
  await expect(form.getByPlaceholder("State")).toHaveValue("TX");
  await expect(form.getByTestId("chosen-place")).toContainText("(512) 555-0142");

  await form.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page).toHaveURL(/\/menu$/);
  const id = new URL(page.url()).pathname.split("/")[2];
  const [row] = await query(`select name, "addressLine", city, region, "postalCode", phone, "timeZone", "googleMapsUrl", "customLinkUrl" from "Restaurant" where id = $1`, [id]);
  expect(row).toEqual({
    name,
    addressLine: "400 Fake Avenue",
    city: "Austin",
    region: "TX",
    postalCode: "78701",
    phone: "(512) 555-0142",
    timeZone: "America/Chicago",
    googleMapsUrl: "https://www.google.com/maps/search/?api=1&query=Copper%20Kettle",
    customLinkUrl: "https://copper-kettle.example.com",
  });
});

test("chọn gợi ý rồi sửa tên: không gửi địa chỉ của quán đã chọn; không phải nhân viên thì không gọi được", async ({ page, browser }) => {
  await signIn(page, staffEmail());
  const t = tag();
  await page.route("**/api/places?q=*", (route) =>
    route.fulfill({ json: { places: [{ ref: "W9", name: `Maple Bakery ${t}`, addressLine: "9 Fake Rd", city: "Boise", region: "ID", postalCode: null, timeZone: "America/Denver", googleMapsUrl: "https://www.google.com/maps/search/?api=1&query=m" }] } }),
  );
  await page.goto("/restaurants");
  await page.waitForLoadState("networkidle");
  const form = page.getByRole("form", { name: "Add a restaurant" });
  const input = form.getByRole("combobox", { name: "Restaurant name" });
  await input.pressSequentially("Maple");
  await page.getByRole("option").first().click();
  await expect(form.getByTestId("chosen-place")).toBeVisible();
  // Sửa tên: thành quán khác, bỏ địa chỉ đã chọn (thành phố, bang vẫn giữ để sửa tiếp)
  await input.fill(`Maple Bakery Two ${t}`);
  await expect(form.getByTestId("chosen-place")).toHaveCount(0);
  await input.press("Escape");
  await form.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page).toHaveURL(/\/menu$/);
  const id = new URL(page.url()).pathname.split("/")[2];
  const [row] = await query(`select city, region, "addressLine", "googleMapsUrl", "timeZone" from "Restaurant" where id = $1`, [id]);
  expect(row).toEqual({ city: "Boise", region: "ID", addressLine: null, googleMapsUrl: null, timeZone: "America/Denver" }); // múi giờ đoán theo bang

  const other = await (await browser.newContext()).newPage();
  await signIn(other, uniqueEmail("not-staff"));
  expect((await other.request.get("/api/places?q=maple bakery")).status()).toBe(404);
});

async function newRestaurant(page: Page, name: string) {
  await page.goto("/restaurants");
  const form = page.getByRole("form", { name: "Add a restaurant" });
  await form.getByPlaceholder("Restaurant name").fill(name);
  await form.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page).toHaveURL(/\/menu$/);
  return new URL(page.url()).pathname.split("/")[2];
}

async function readyJob(restaurantId: string, fileName: string, items: { name: string; priceCents: number | null }[]) {
  const id = `e2ejob${Date.now()}${Math.floor(Math.random() * 1e6)}`;
  const result = { categories: [{ name: "Mains", items: items.map((i) => ({ ...i, description: null, variants: [], optionGroups: [] })) }] };
  await query(
    `insert into "MenuJob" (id, "restaurantId", "fileKey", "fileName", "fileSize", mime, status, result, dishes, "updatedAt", "finishedAt")
     values ($1, $2, $3, $4, 1000, 'application/pdf', 'READY', $5, $6, now(), now())`,
    [id, restaurantId, `menu-files/${restaurantId}/${id}.pdf`, fileName, JSON.stringify(result), items.length],
  );
  return id;
}

test("Approve all: chỉ thêm file sạch; quán đã có menu hoặc món thiếu giá thì phải duyệt tay", async ({ page }) => {
  await signIn(page, staffEmail());
  const t = tag();
  const a = await newRestaurant(page, `Quick Approve Taqueria ${t}`);
  const b = await newRestaurant(page, `Needs Review Pho ${t}`);
  await readyJob(a, `taqueria-${t}-1.pdf`, [{ name: "Carnitas Taco", priceCents: 450 }, { name: "Horchata", priceCents: 300 }]);
  await readyJob(a, `taqueria-${t}-2.pdf`, [{ name: "Churros", priceCents: 500 }]); // cùng quán: sau file 1 thì quán đã có menu
  const pending = await readyJob(b, `pho-${t}.pdf`, [{ name: "Pho Tai", priceCents: 1395 }, { name: "Market Soup", priceCents: null }]);

  await page.goto("/restaurants/bulk");
  const uploads = page.getByRole("list", { name: "Uploads" });
  const row = (file: string) => uploads.getByRole("listitem").filter({ hasText: file });
  await expect(row(`pho-${t}.pdf`)).toContainText("1 dish needs a price");
  await expect(row(`taqueria-${t}-1.pdf`)).toContainText("Every dish has a price");

  await page.getByRole("button", { name: /^Approve \d+ clean files?$/ }).click();
  await page.getByRole("button", { name: "Yes, add" }).click();
  const note = page.getByRole("status").filter({ hasText: "to their menus" });
  await expect(note).toContainText("Added 1 file (2 dishes)");
  await expect(note).toContainText(`taqueria-${t}-2.pdf: The restaurant already has a menu`);

  await expect(row(`taqueria-${t}-1.pdf`).getByTestId("job-status")).toHaveText("Added · 2 dishes");
  await expect(row(`taqueria-${t}-2.pdf`)).toContainText("Restaurant already has a menu");
  await expect(row(`pho-${t}.pdf`).getByRole("link", { name: "Review" })).toBeVisible();

  const dishes = await query<{ name: string; restaurantId: string }>(`select name, "restaurantId" from "MenuItem" where "restaurantId" = any($1) order by name`, [[a, b]]);
  expect(dishes).toEqual([
    { name: "Carnitas Taco", restaurantId: a },
    { name: "Horchata", restaurantId: a },
  ]);
  const [job] = await query<{ status: string }>(`select status from "MenuJob" where id = $1`, [pending]);
  expect(job.status).toBe("READY");
  // Người duyệt được ghi lại (giống bấm Add ở màn hình duyệt)
  const [{ updated }] = await query<{ updated: string }>(`select status as updated from "MenuJob" where "restaurantId" = $1 and "fileName" = $2`, [a, `taqueria-${t}-1.pdf`]);
  expect(updated).toBe("APPLIED");
});
