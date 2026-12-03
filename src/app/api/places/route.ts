import { NextResponse, type NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { isPlaceRef, placeDetails, searchPlaces, type Place, type PlaceDetails } from "@/lib/places/osm";
import { isStaff } from "@/lib/restaurant";

// Gợi ý quán cho ô "Add a restaurant" (chỉ nhân viên).
//   GET /api/places?q=joe's pizza new york  → { places: Place[] }
//   GET /api/places?ref=N931799207          → { details: { phone, website } }
// Trình duyệt gọi qua đây (không gọi thẳng OpenStreetMap): lưu đệm kết quả, và dịch vụ ngoài lỗi thì chỉ trả danh sách rỗng.

const CACHE_MAX = 300;
const CACHE_MS = 10 * 60_000;
const cache = new Map<string, { at: number; value: unknown }>();

async function cached<T>(key: string, load: () => Promise<T>): Promise<T> {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.value as T;
  const value = await load();
  if (cache.size >= CACHE_MAX) cache.delete(cache.keys().next().value!);
  cache.set(key, { at: Date.now(), value });
  return value;
}

export async function GET(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user || !isStaff(user)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  // Bộ kiểm tra tự động tắt gợi ý (PLACES_SEARCH=off), để không gọi dịch vụ ngoài mỗi lần gõ tên quán thử
  if (process.env.PLACES_SEARCH === "off") return NextResponse.json({ places: [], details: { phone: null, website: null } });
  const params = request.nextUrl.searchParams;
  const ref = params.get("ref");
  try {
    if (ref !== null) {
      if (!isPlaceRef(ref)) return NextResponse.json({ error: "Bad ref" }, { status: 400 });
      const details = await cached<PlaceDetails>(`ref:${ref}`, () => placeDetails(ref));
      return NextResponse.json({ details });
    }
    const q = (params.get("q") ?? "").trim().replace(/\s+/g, " ");
    if (q.length < 3) return NextResponse.json({ places: [] });
    const places = await cached<Place[]>(`q:${q.toLowerCase()}`, () => searchPlaces(q));
    return NextResponse.json({ places });
  } catch (e) {
    console.error("[places]", e instanceof Error ? e.message : e);
    return NextResponse.json(ref !== null ? { details: { phone: null, website: null } } : { places: [], unavailable: true });
  }
}
