import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { MenuFileMissingError, isMenuFileOf, menuFileViewUrl, readMenuFile } from "@/lib/menu-files";
import { findRestaurantFor } from "@/lib/restaurant";

// GET /restaurants/<id>/menu/file?job=<jobId>: file menu gốc của một lần Bulk upload (PDF/ảnh),
// để xem cạnh danh sách món khi duyệt. Chỉ người được làm quán đó mới xem được.

export async function GET(req: Request, { params }: RouteContext<"/restaurants/[rid]/menu/file">) {
  const user = await getCurrentUser();
  if (!user) return new NextResponse("Sign in again", { status: 401 });
  const restaurant = await findRestaurantFor(user, (await params).rid);
  if (!restaurant) return new NextResponse("Not found", { status: 404 });
  const jobId = new URL(req.url).searchParams.get("job") ?? "";
  const job = await db.menuJob.findFirst({ where: { id: jobId, restaurantId: restaurant.id }, select: { fileKey: true, mime: true } });
  if (!job || !isMenuFileOf(restaurant.id, job.fileKey)) return new NextResponse("Not found", { status: 404 });

  const url = await menuFileViewUrl(job.fileKey, job.mime);
  if (url) return NextResponse.redirect(url, 307);
  try {
    const bytes = await readMenuFile(job.fileKey);
    return new NextResponse(Buffer.from(bytes), { headers: { "Content-Type": job.mime, "Content-Disposition": "inline", "Cache-Control": "private, max-age=600" } });
  } catch (e) {
    if (e instanceof MenuFileMissingError) return new NextResponse("File not found", { status: 404 });
    throw e;
  }
}
