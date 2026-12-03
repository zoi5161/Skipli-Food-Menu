"use server";

import { after } from "next/server";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { createMenuUpload, deleteMenuFile, isMenuFileMime, isMenuFileOf, type UploadTicket } from "@/lib/menu-files";
import { expireRestaurantCache } from "@/lib/menu/expire";
import { applyMenuImport, importInput } from "@/lib/menu/import";
import { checkJob, jobPriceWarnings, type JobCheck } from "@/lib/menu/job-check";
import { needsWorker, runWorker, startWorkers } from "@/lib/menu/jobs";
import { findRestaurantFor, isStaff } from "@/lib/restaurant";

// Trang Bulk upload: tải nhiều file menu lên, AI đọc phía sau, nhân viên duyệt sau. Chỉ nhân viên Skipli.

async function staff() {
  const user = await requireUser();
  if (!isStaff(user)) throw new Error("USER:Only the Skipli team can do this");
  return user;
}
const msg = (e: unknown) => (e instanceof Error && e.message.startsWith("USER:") ? e.message.slice(5) : "Something went wrong. Please try again.");

export async function startBulkUpload(input: { restaurantId: string; mime: string; size: number }): Promise<{ ok: true; ticket: UploadTicket } | { ok: false; error: string }> {
  try {
    const user = await staff();
    const restaurant = await findRestaurantFor(user, String(input?.restaurantId ?? ""));
    if (!restaurant) throw new Error("USER:Choose a restaurant for this file");
    if (!isMenuFileMime(input.mime)) throw new Error("USER:Use a PDF, JPG, PNG or WebP file");
    return { ok: true, ticket: await createMenuUpload(restaurant.id, input.mime, Number(input.size)) };
  } catch (e) {
    return { ok: false, error: msg(e) };
  }
}

/** File đã tải lên kho xong: thêm vào hàng chờ và bắt đầu đọc phía sau. */
export async function queueMenuJob(input: { restaurantId: string; key: string; fileName: string; size: number; mime: string }): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const user = await staff();
    const restaurant = await findRestaurantFor(user, String(input?.restaurantId ?? ""));
    if (!restaurant || !isMenuFileOf(restaurant.id, input.key) || !isMenuFileMime(input.mime)) throw new Error("USER:Upload the file again");
    await db.menuJob.create({
      data: { restaurantId: restaurant.id, fileKey: input.key, fileName: String(input.fileName).slice(0, 200), fileSize: Math.max(0, Number(input.size) | 0), mime: input.mime, createdByEmail: user.email },
    });
    after(() => startWorkers());
    return { ok: true };
  } catch (e) {
    return { ok: false, error: msg(e) };
  }
}

export type JobRow = {
  id: string;
  restaurantId: string;
  restaurantName: string;
  fileName: string;
  status: "QUEUED" | "READING" | "READY" | "FAILED" | "APPLIED" | "DISMISSED";
  dishes: number;
  error: string | null;
  createdAt: string;
  /** File đã đọc xong: duyệt nhanh được không (xem checkJob), và số món thiếu giá / giá $0 */
  check?: JobCheck;
  warnings?: number;
};

/** Các file gần đây (trang tự gọi lại vài giây một lần khi còn file đang đọc). Còn file chờ mà không ai đọc thì gọi thêm worker. */
export async function listJobs(): Promise<JobRow[]> {
  await staff();
  const jobs = await db.menuJob.findMany({
    where: { status: { not: "DISMISSED" } },
    orderBy: { createdAt: "desc" },
    take: 100,
    select: { id: true, restaurantId: true, fileName: true, status: true, dishes: true, error: true, createdAt: true, restaurant: { select: { name: true } } },
  });
  const ready = jobs.filter((j) => j.status === "READY");
  const [results, menuSizes] = ready.length
    ? await Promise.all([
        db.menuJob.findMany({ where: { id: { in: ready.map((j) => j.id) } }, select: { id: true, result: true } }),
        db.menuItem.groupBy({ by: ["restaurantId"], where: { restaurantId: { in: [...new Set(ready.map((j) => j.restaurantId))] } }, _count: { _all: true } }),
      ])
    : [[], []];
  const warningsOf = new Map(results.map((r) => [r.id, jobPriceWarnings(r.result)]));
  const dishesIn = new Map(menuSizes.map((m) => [m.restaurantId, m._count._all]));
  if (await needsWorker()) after(() => runWorker());
  return jobs.map((j) => ({
    id: j.id,
    restaurantId: j.restaurantId,
    restaurantName: j.restaurant.name,
    fileName: j.fileName,
    status: j.status,
    dishes: j.dishes,
    error: j.error,
    createdAt: j.createdAt.toISOString(),
    ...(j.status === "READY" ? { warnings: warningsOf.get(j.id) ?? 0, check: checkJob(warningsOf.get(j.id) ?? 0, dishesIn.get(j.restaurantId) ?? 0) } : {}),
  }));
}

export async function retryJob(jobId: string): Promise<{ ok: boolean }> {
  await staff();
  const r = await db.menuJob.updateMany({ where: { id: String(jobId), status: "FAILED" }, data: { status: "QUEUED", attempts: 0, error: null } });
  if (r.count) after(() => startWorkers());
  return { ok: r.count > 0 };
}

export async function dismissJob(jobId: string): Promise<{ ok: boolean }> {
  await staff();
  const job = await db.menuJob.findFirst({ where: { id: String(jobId), status: { in: ["READY", "FAILED", "QUEUED"] } }, select: { id: true, fileKey: true } });
  if (!job) return { ok: false };
  await db.menuJob.update({ where: { id: job.id }, data: { status: "DISMISSED" } });
  after(() => deleteMenuFile(job.fileKey));
  return { ok: true };
}

export type ApproveResult = { ok: true; approved: number; dishes: number; skipped: { fileName: string; reason: string }[] } | { ok: false; error: string };

/**
 * "Approve all": thêm thẳng vào menu những file không cần sửa gì (quán chưa có món, không món nào thiếu giá).
 * Kiểm tra lại từng file ở đây (không tin trình duyệt); file không đủ điều kiện thì bỏ qua và báo lý do.
 */
export async function approveJobs(jobIds: string[]): Promise<ApproveResult> {
  try {
    const user = await staff();
    if (!Array.isArray(jobIds) || jobIds.length === 0) throw new Error("USER:Nothing to approve");
    if (jobIds.length > 100) throw new Error("USER:Approve up to 100 files at a time");
    const jobs = await db.menuJob.findMany({
      where: { id: { in: jobIds.map(String) } },
      orderBy: { createdAt: "asc" },
      select: { id: true, fileName: true, status: true, result: true, restaurant: { select: { id: true, slug: true } } },
    });
    let approved = 0;
    let dishes = 0;
    const skipped: { fileName: string; reason: string }[] = [];
    for (const job of jobs) {
      const skip = (reason: string) => skipped.push({ fileName: job.fileName, reason });
      if (job.status !== "READY") {
        skip(job.status === "APPLIED" ? "Already added" : "Not ready");
        continue;
      }
      // Hai file cho cùng một quán: file đầu được thêm, file sau thấy quán đã có menu nên phải duyệt tay
      const menuDishes = await db.menuItem.count({ where: { restaurantId: job.restaurant.id } });
      const check = checkJob(jobPriceWarnings(job.result), menuDishes);
      if (check !== "clean") {
        skip(check === "has-menu" ? "The restaurant already has a menu" : "Some dishes need a price");
        continue;
      }
      try {
        const parsed = importInput.parse({ mode: "add", jobId: job.id, categories: (job.result as { categories?: unknown } | null)?.categories ?? [] });
        const r = await applyMenuImport(job.restaurant.id, user.email, parsed);
        expireRestaurantCache(job.restaurant);
        approved++;
        dishes += r.added;
      } catch (e) {
        skip(e instanceof Error && e.message.startsWith("USER:") ? e.message.slice(5) : "Could not add. Open it to review.");
      }
    }
    return { ok: true, approved, dishes, skipped };
  } catch (e) {
    return { ok: false, error: msg(e) };
  }
}
