// Gợi ý quán thật khi gõ tên ở ô "Add a restaurant", dùng dữ liệu OpenStreetMap (miễn phí, không cần key).
// - Tìm: Photon (photon.komoot.io), nhanh, chịu được tìm khi đang gõ.
// - Chi tiết (số điện thoại, website): Nominatim, chỉ gọi khi nhân viên chọn một quán.
// Phần đọc kết quả (toPlace, US_STATES) không gọi mạng, để dễ viết test. Muốn đổi sang Google Places thì chỉ sửa file này.
import { timeZoneForState } from "@/lib/studio/restaurant-csv";

export type Place = {
  /** Mã OpenStreetMap, ví dụ "N931799207" (N = điểm, W = đường/khu, R = quan hệ) */
  ref: string;
  name: string;
  addressLine: string | null;
  city: string | null;
  /** Mã bang 2 chữ (TX, CA...) */
  region: string | null;
  postalCode: string | null;
  timeZone: string | null;
  googleMapsUrl: string;
};
export type PlaceDetails = { phone: string | null; website: string | null };

// Người dùng tự nhận diện khi gọi dịch vụ công cộng của OpenStreetMap (điều kiện sử dụng). Tên chung, không lộ thông tin quán.
const USER_AGENT = "menu-studio/1.0 (restaurant name lookup)";
const PHOTON = "https://photon.komoot.io/api/";
const NOMINATIM = "https://nominatim.openstreetmap.org/lookup";
// Chỉ lấy chỗ ăn uống
const FOOD_TAGS = ["amenity:restaurant", "amenity:cafe", "amenity:fast_food", "amenity:bar", "amenity:pub", "amenity:ice_cream", "amenity:food_court", "shop:bakery"];
// Khung bao nước Mỹ (cả Alaska, Hawaii); lọc thêm theo mã nước vì khung này chứa cả Canada, Mexico
const US_BBOX = "-170,17,-65,72";

export const US_STATES: Record<string, string> = {
  alabama: "AL", alaska: "AK", arizona: "AZ", arkansas: "AR", california: "CA", colorado: "CO", connecticut: "CT", delaware: "DE",
  "district of columbia": "DC", florida: "FL", georgia: "GA", hawaii: "HI", idaho: "ID", illinois: "IL", indiana: "IN", iowa: "IA",
  kansas: "KS", kentucky: "KY", louisiana: "LA", maine: "ME", maryland: "MD", massachusetts: "MA", michigan: "MI", minnesota: "MN",
  mississippi: "MS", missouri: "MO", montana: "MT", nebraska: "NE", nevada: "NV", "new hampshire": "NH", "new jersey": "NJ",
  "new mexico": "NM", "new york": "NY", "north carolina": "NC", "north dakota": "ND", ohio: "OH", oklahoma: "OK", oregon: "OR",
  pennsylvania: "PA", "rhode island": "RI", "south carolina": "SC", "south dakota": "SD", tennessee: "TN", texas: "TX", utah: "UT",
  vermont: "VT", virginia: "VA", washington: "WA", "west virginia": "WV", wisconsin: "WI", wyoming: "WY", "puerto rico": "PR",
};

export function stateCode(state: unknown): string | null {
  if (typeof state !== "string" || !state.trim()) return null;
  const s = state.trim();
  if (/^[A-Za-z]{2}$/.test(s)) return s.toUpperCase();
  return US_STATES[s.toLowerCase()] ?? null;
}

const text = (v: unknown, max: number) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null);

/** Một kết quả của Photon (GeoJSON) → quán. Không phải quán ở Mỹ, hoặc không có tên thì null. */
export function toPlace(feature: unknown): Place | null {
  const f = feature as { properties?: Record<string, unknown>; geometry?: { coordinates?: unknown } } | null;
  const p = f?.properties;
  if (!p || String(p.countrycode ?? "").toUpperCase() !== "US") return null;
  const name = text(p.name, 80);
  const type = String(p.osm_type ?? "");
  const id = Number(p.osm_id);
  if (!name || !["N", "W", "R"].includes(type) || !Number.isFinite(id)) return null;
  const street = [text(p.housenumber, 20), text(p.street, 100)].filter(Boolean).join(" ");
  const city = text(p.city, 60) ?? text(p.town, 60) ?? text(p.village, 60) ?? text(p.district, 60);
  const region = stateCode(p.state);
  const postalCode = text(p.postcode, 12);
  const query = [name, street, city, region].filter(Boolean).join(", ");
  return {
    ref: `${type}${id}`,
    name,
    addressLine: street ? street.slice(0, 120) : null,
    city,
    region,
    postalCode,
    timeZone: timeZoneForState(region) ?? null,
    googleMapsUrl: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`,
  };
}

/** Tìm quán theo tên (có thể kèm thành phố). Tối đa `limit` quán ở Mỹ, bỏ quán trùng (cùng tên, cùng địa chỉ). */
export async function searchPlaces(q: string, limit = 6): Promise<Place[]> {
  const url = new URL(PHOTON);
  url.searchParams.set("q", q.slice(0, 120));
  url.searchParams.set("limit", "15");
  url.searchParams.set("lang", "en");
  url.searchParams.set("bbox", US_BBOX);
  for (const t of FOOD_TAGS) url.searchParams.append("osm_tag", t);
  const res = await fetch(url, { headers: { "User-Agent": USER_AGENT }, signal: AbortSignal.timeout(6_000) }); // dịch vụ công cộng, đôi khi chậm lần đầu
  if (!res.ok) throw new Error(`Photon ${res.status}`);
  const data = (await res.json()) as { features?: unknown[] };
  const out: Place[] = [];
  const seen = new Set<string>();
  for (const f of data.features ?? []) {
    const place = toPlace(f);
    if (!place) continue;
    const key = `${place.name}|${place.addressLine}|${place.city}`.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(place);
    if (out.length >= limit) break;
  }
  return out;
}

export const isPlaceRef = (ref: unknown): ref is string => typeof ref === "string" && /^[NWR]\d{1,15}$/.test(ref);

/** Số điện thoại và website của một quán (nhiều quán trên OpenStreetMap không có). */
export async function placeDetails(ref: string): Promise<PlaceDetails> {
  const url = new URL(NOMINATIM);
  url.searchParams.set("osm_ids", ref);
  url.searchParams.set("extratags", "1");
  url.searchParams.set("format", "json");
  const res = await fetch(url, { headers: { "User-Agent": USER_AGENT }, signal: AbortSignal.timeout(4_000) });
  if (!res.ok) throw new Error(`Nominatim ${res.status}`);
  const [row] = (await res.json()) as { extratags?: Record<string, string> }[];
  const tags = row?.extratags ?? {};
  const website = text(tags.website ?? tags["contact:website"], 300);
  return {
    phone: text(tags.phone ?? tags["contact:phone"], 30)?.split(";")[0].trim() ?? null,
    website: website && /^https?:\/\/\S+\.\S+/i.test(website) ? website : null,
  };
}
