import { describe, expect, it } from "vitest";
import { checkJob, jobPriceWarnings } from "@/lib/menu/job-check";
import { stateCode, toPlace } from "@/lib/places/osm";
import { csvCell, csvRow, listWhere, readListParams } from "@/lib/studio/list";

describe("gợi ý quán (OpenStreetMap)", () => {
  const feature = (p: Record<string, unknown>) => ({ type: "Feature", geometry: { type: "Point", coordinates: [-74.002, 40.73] }, properties: p });

  it("đọc một quán ở Mỹ: địa chỉ, mã bang, múi giờ, link Google Maps", () => {
    const p = toPlace(
      feature({ osm_type: "N", osm_id: 931799207, name: "Joe's Pizza", housenumber: "7", street: "Carmine Street", city: "New York", state: "New York", postcode: "10014", countrycode: "US" }),
    );
    expect(p).toMatchObject({ ref: "N931799207", name: "Joe's Pizza", addressLine: "7 Carmine Street", city: "New York", region: "NY", postalCode: "10014", timeZone: "America/New_York" });
    expect(p!.googleMapsUrl).toBe("https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent("Joe's Pizza, 7 Carmine Street, New York, NY"));
  });

  it("bỏ quán ngoài nước Mỹ, quán không tên; thiếu số nhà / thành phố vẫn dùng được", () => {
    expect(toPlace(feature({ osm_type: "N", osm_id: 1, name: "Starbucks", city: "Hong Kong", countrycode: "CN" }))).toBeNull();
    expect(toPlace(feature({ osm_type: "N", osm_id: 2, countrycode: "US" }))).toBeNull();
    expect(toPlace(null)).toBeNull();
    expect(toPlace(feature({ osm_type: "W", osm_id: 3, name: "Casa Lupita", street: "Castaic Road", state: "California", countrycode: "US" }))).toMatchObject({
      addressLine: "Castaic Road",
      city: null,
      region: "CA",
      timeZone: "America/Los_Angeles",
    });
  });

  it("tên bang → mã bang", () => {
    expect(stateCode("Texas")).toBe("TX");
    expect(stateCode("district of columbia")).toBe("DC");
    expect(stateCode("wa")).toBe("WA");
    expect(stateCode("Ontario")).toBeNull();
    expect(stateCode(undefined)).toBeNull();
  });
});

describe("Approve all ở Bulk upload", () => {
  const result = (items: unknown[]) => ({ categories: [{ name: "Drinks", items }] });

  it("đếm món thiếu giá / giá $0 giống màn hình duyệt", () => {
    expect(jobPriceWarnings(result([{ name: "Latte", priceCents: 450, variants: [] }]))).toBe(0);
    expect(
      jobPriceWarnings(
        result([
          { name: "Soup", priceCents: null, variants: [] },
          { name: "Water", priceCents: 0, variants: [] },
          { name: "Tea", priceCents: null, variants: [{ name: "S", priceCents: 300 }, { name: "L", priceCents: 0 }] },
          { name: "Coffee", priceCents: null, variants: [{ name: "S", priceCents: 300 }, { name: "L", priceCents: 400 }] },
        ]),
      ),
    ).toBe(3);
    expect(jobPriceWarnings(null)).toBe(0);
    expect(jobPriceWarnings({ categories: "bad" })).toBe(0);
  });

  it("chỉ duyệt nhanh khi quán chưa có món và không món nào cần xem giá", () => {
    expect(checkJob(0, 0)).toBe("clean");
    expect(checkJob(2, 0)).toBe("warnings");
    expect(checkJob(0, 5)).toBe("has-menu");
    expect(checkJob(2, 5)).toBe("has-menu");
  });
});

describe("xuất CSV danh sách quán", () => {
  it("bọc ô có dấu phẩy / ngoặc kép, chặn công thức Excel nhưng giữ số điện thoại", () => {
    expect(csvRow(["Joe's Pizza", "7 Carmine St, Unit 2", 'The "Best"', null, 3])).toBe(`Joe's Pizza,"7 Carmine St, Unit 2","The ""Best""",,3`);
    expect(csvCell("=HYPERLINK(1)")).toBe("'=HYPERLINK(1)");
    expect(csvCell("@cmd")).toBe("'@cmd");
    expect(csvCell("+1 212-366-1182")).toBe("+1 212-366-1182");
    expect(csvCell("-5")).toBe("-5");
  });

  it("đọc bộ lọc và ô tìm kiếm", () => {
    expect(readListParams({ q: "  pho ", filter: "live" })).toEqual({ q: "pho", filter: "live" });
    expect(readListParams({ filter: "bad", q: ["a"] })).toEqual({ q: "", filter: "all" });
    expect(listWhere({ ownerId: "u1" }, "", "no-menu")).toEqual({ ownerId: "u1", items: { none: {} } });
  });
});
