"use client";

import Link from "next/link";
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { Spinner } from "@/components/page-loading";
import { cx } from "@/components/ui";
import { restaurantPath } from "@/lib/restaurant-path";
import { bestRestaurant } from "@/lib/studio/match";
import { MAX_MENU_FILE_MB, isPdfFile, menuFileMime, putFile } from "@/lib/upload-client";
import { approveJobs, dismissJob, listJobs, queueMenuJob, retryJob, startBulkUpload, type JobRow } from "./actions";

// Bulk upload: chọn nhiều file menu, gắn mỗi file với một quán (gợi ý theo tên file), bấm tải lên.
// AI đọc phía sau trên máy chủ (đóng trang vẫn chạy); bảng bên dưới cập nhật trạng thái vài giây một lần.

type R = { id: string; name: string; place: string };
type Pending = { key: string; file: File; restaurantId: string; label: string; progress: number; state: "ready" | "uploading" | "done" | "error"; error?: string };

const label = (r: R) => (r.place ? `${r.name} — ${r.place}` : r.name);
const OK_TYPES = ["application/pdf", "image/jpeg", "image/png", "image/webp"];
const ACTIVE = new Set(["QUEUED", "READING"]);

export function BulkUpload({ restaurants, initialJobs }: { restaurants: R[]; initialJobs: JobRow[] }) {
  const inputId = useId();
  const listId = useId();
  const [pending, setPending] = useState<Pending[]>([]);
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false); // đang kéo file vào khung
  const [jobs, setJobs] = useState(initialJobs);
  const [approving, setApproving] = useState(false);
  const [confirmApprove, setConfirmApprove] = useState(false);
  const [approveNote, setApproveNote] = useState<{ text: string; skipped: { fileName: string; reason: string }[]; error?: boolean } | null>(null);
  const byLabel = useMemo(() => new Map(restaurants.map((r) => [label(r).toLowerCase(), r])), [restaurants]);
  const seq = useRef(0);

  function add(files: FileList | null) {
    if (!files) return;
    const next: Pending[] = Array.from(files).map((file) => {
      const mime = menuFileMime(file);
      const match = bestRestaurant(file.name, restaurants);
      const tooBig = file.size > MAX_MENU_FILE_MB * 1024 * 1024;
      const badType = !OK_TYPES.includes(mime);
      return {
        key: `f${seq.current++}`,
        file,
        restaurantId: match?.id ?? "",
        label: match ? label(match) : "",
        progress: 0,
        state: tooBig || badType ? "error" : "ready",
        error: badType ? "Use a PDF, JPG, PNG or WebP file" : tooBig ? `Over ${MAX_MENU_FILE_MB} MB` : undefined,
      };
    });
    setPending((p) => [...p, ...next]);
  }

  const edit = (key: string, patch: Partial<Pending>) => setPending((p) => p.map((x) => (x.key === key ? { ...x, ...patch } : x)));
  const readyRows = pending.filter((p) => p.state === "ready");
  const missing = readyRows.filter((p) => !p.restaurantId).length;

  const refresh = useCallback(async () => {
    try {
      setJobs(await listJobs());
    } catch {
      // mạng chập chờn: lần sau thử lại
    }
  }, []);

  async function uploadAll() {
    setBusy(true);
    for (const p of readyRows) {
      edit(p.key, { state: "uploading", progress: 0, error: undefined });
      try {
        const mime = menuFileMime(p.file);
        const t = await startBulkUpload({ restaurantId: p.restaurantId, mime, size: p.file.size });
        if (!t.ok) throw new Error(t.error);
        await putFile(t.ticket.url, t.ticket.headers, p.file, (f) => edit(p.key, { progress: f }));
        const q = await queueMenuJob({ restaurantId: p.restaurantId, key: t.ticket.key, fileName: p.file.name, size: p.file.size, mime });
        if (!q.ok) throw new Error(q.error);
        edit(p.key, { state: "done", progress: 1 });
      } catch (e) {
        // Tải lỗi (mạng, kho từ chối): để lại "ready" kèm lỗi, bấm nút tải lên lần nữa là thử lại
        edit(p.key, { state: "ready", progress: 0, error: e instanceof Error ? e.message : "Upload failed" });
      }
    }
    setBusy(false);
    setPending((list) => list.filter((x) => x.state !== "done"));
    refresh();
  }

  // Còn file đang chờ / đang đọc thì 4 giây hỏi lại một lần
  const active = jobs.some((j) => ACTIVE.has(j.status));
  useEffect(() => {
    if (!active) return;
    const t = setInterval(refresh, 4000);
    return () => clearInterval(t);
  }, [active, refresh]);

  // File duyệt nhanh được: quán chưa có món và không món nào thiếu giá (máy chủ kiểm tra lại khi bấm)
  const clean = jobs.filter((j) => j.status === "READY" && j.check === "clean");

  async function approveAll() {
    setConfirmApprove(false);
    setApproving(true);
    setApproveNote(null);
    const r = await approveJobs(clean.map((j) => j.id)).catch(() => ({ ok: false as const, error: "Could not reach the server. Check your connection and try again." }));
    setApproving(false);
    if (!r.ok) setApproveNote({ text: r.error, skipped: [], error: true });
    else
      setApproveNote({
        text: `Added ${r.approved} ${r.approved === 1 ? "file" : "files"} (${r.dishes} ${r.dishes === 1 ? "dish" : "dishes"}) to their menus.`,
        skipped: r.skipped,
      });
    refresh();
  }

  const counts = {
    reading: jobs.filter((j) => ACTIVE.has(j.status)).length,
    ready: jobs.filter((j) => j.status === "READY").length,
    failed: jobs.filter((j) => j.status === "FAILED").length,
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight">Bulk upload</h1>
        <p className="mt-1 max-w-2xl text-neutral-600">
          Upload menu PDFs (or photos) for many restaurants at once. The AI reads them in the background, so you can close this page. Then open each one to review and add it to the menu.
        </p>
      </div>

      <section aria-label="Files to upload" className="space-y-3">
        <label
          htmlFor={inputId}
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            add(e.dataTransfer.files);
          }}
          className={cx(
            "flex cursor-pointer flex-col items-center justify-center gap-1 rounded-2xl border-2 border-dashed px-6 py-8 text-center transition",
            dragging ? "border-brand bg-brand-soft" : "border-neutral-300 bg-white hover:border-brand",
          )}
        >
          <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="text-brand" aria-hidden>
            <path d="M12 16V4m0 0l-4 4m4-4l4 4M4 16v2a2 2 0 002 2h12a2 2 0 002-2v-2" />
          </svg>
          <span className="font-semibold">{dragging ? "Drop the files here" : "Drag menu files here, or click to choose"}</span>
          <span className="text-sm text-neutral-500">PDF, JPG, PNG or WebP · up to {MAX_MENU_FILE_MB} MB each · many at once</span>
        </label>
        <input
          id={inputId}
          type="file"
          multiple
          accept="application/pdf,.pdf,image/jpeg,image/png,image/webp"
          className="sr-only"
          aria-label="Menu files"
          onChange={(e) => {
            add(e.target.files);
            e.target.value = "";
          }}
        />

        {pending.length > 0 && (
          <>
            <datalist id={listId}>
              {restaurants.map((r) => (
                <option key={r.id} value={label(r)} />
              ))}
            </datalist>
            <ul className="divide-y divide-neutral-100 rounded-2xl border border-neutral-200 bg-white">
              {pending.map((p) => (
                <li key={p.key} className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center">
                  <div className="min-w-0 sm:w-64">
                    <p className="truncate font-medium" title={p.file.name}>
                      <span className="mr-1.5 rounded bg-neutral-100 px-1.5 py-0.5 text-[10px] font-bold text-neutral-600">{isPdfFile(p.file) ? "PDF" : "PHOTO"}</span>
                      {p.file.name}
                    </p>
                    <p className="text-xs text-neutral-500">{(p.file.size / 1024 / 1024).toFixed(1)} MB</p>
                  </div>
                  <div className="min-w-0 flex-1">
                    <input
                      list={listId}
                      aria-label={`Restaurant for ${p.file.name}`}
                      placeholder="Type to find the restaurant"
                      value={p.label}
                      disabled={p.state !== "ready" && p.state !== "error"}
                      onChange={(e) => {
                        const r = byLabel.get(e.target.value.toLowerCase());
                        edit(p.key, { label: e.target.value, restaurantId: r?.id ?? "" });
                      }}
                      className={cx(
                        "w-full rounded-xl border bg-white px-3 py-2 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/20",
                        p.state === "ready" && !p.restaurantId ? "border-amber-400" : "border-neutral-300",
                      )}
                    />
                    {p.state === "ready" && !p.restaurantId && <p className="mt-1 text-xs text-amber-700">Choose the restaurant from the list</p>}
                    {p.error && <p className="mt-1 text-xs text-red-600">{p.error}</p>}
                  </div>
                  <div className="flex items-center gap-2 sm:w-40 sm:justify-end">
                    {p.state === "uploading" && (
                      <span className="flex w-full items-center gap-2 text-sm text-neutral-600" role="progressbar" aria-valuenow={Math.round(p.progress * 100)} aria-label={`Uploading ${p.file.name}`}>
                        <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-neutral-200">
                          <span className="block h-full rounded-full bg-brand transition-[width]" style={{ width: `${Math.max(4, Math.round(p.progress * 100))}%` }} />
                        </span>
                        <span className="w-9 text-right tabular-nums">{Math.round(p.progress * 100)}%</span>
                      </span>
                    )}
                    {(p.state === "ready" || p.state === "error") && (
                      <button type="button" onClick={() => setPending((l) => l.filter((x) => x.key !== p.key))} className="text-sm font-medium text-neutral-500 hover:text-red-600" aria-label={`Remove ${p.file.name}`}>
                        Remove
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
            <div className="flex flex-wrap items-center gap-3">
              {missing > 0 && <p className="text-sm text-amber-700">{missing} {missing === 1 ? "file needs" : "files need"} a restaurant.</p>}
              <button
                type="button"
                onClick={uploadAll}
                disabled={busy || readyRows.length === 0 || missing > 0}
                className="ml-auto inline-flex items-center gap-2 rounded-full bg-brand px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-dark disabled:opacity-50"
              >
                {busy && <Spinner className="h-4 w-4" />}
                {busy ? "Uploading…" : `Upload and read ${readyRows.length} ${readyRows.length === 1 ? "file" : "files"}`}
              </button>
            </div>
          </>
        )}
      </section>

      <section aria-labelledby="jobs-title" className="space-y-3">
        <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
          <h2 id="jobs-title" className="text-lg font-semibold">
            Recent uploads
          </h2>
          <p className="text-sm text-neutral-500" aria-live="polite">
            {counts.reading} reading · {counts.ready} ready to review · {counts.failed} failed
          </p>
          {clean.length > 0 && (
            <div className="flex items-center gap-2 sm:ml-auto">
              {confirmApprove ? (
                <>
                  <span className="text-sm">
                    Add {clean.length} {clean.length === 1 ? "file" : "files"} without reviewing?
                  </span>
                  <button type="button" onClick={approveAll} className="rounded-full bg-green-600 px-4 py-1.5 text-sm font-semibold text-white hover:bg-green-700">
                    Yes, add
                  </button>
                  <button type="button" onClick={() => setConfirmApprove(false)} className="rounded-full border border-neutral-300 px-4 py-1.5 text-sm font-semibold hover:bg-neutral-50">
                    Cancel
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmApprove(true)}
                  disabled={approving}
                  title="Adds files for restaurants with no menu yet, where every dish has a price"
                  className="inline-flex items-center gap-2 rounded-full bg-green-600 px-4 py-1.5 text-sm font-semibold text-white hover:bg-green-700 disabled:opacity-60"
                >
                  {approving && <Spinner className="h-3.5 w-3.5" />}
                  {approving ? "Adding…" : `Approve ${clean.length} clean ${clean.length === 1 ? "file" : "files"}`}
                </button>
              )}
            </div>
          )}
        </div>
        {clean.length > 0 && !approveNote && (
          <p className="text-sm text-neutral-500">
            Clean files are for restaurants with no menu yet, and every dish has a price. Others need a quick review.
          </p>
        )}
        {approveNote && (
          <div role={approveNote.error ? "alert" : "status"} className={cx("rounded-xl px-4 py-3 text-sm", approveNote.error ? "bg-red-50 text-red-700" : "bg-green-50 text-green-800")}>
            <p>{approveNote.text}</p>
            {approveNote.skipped.length > 0 && (
              <ul className="mt-1 list-disc pl-5 text-amber-800">
                {approveNote.skipped.map((s, i) => (
                  <li key={i}>
                    {s.fileName}: {s.reason}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
        {jobs.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-neutral-300 bg-white p-6 text-center text-neutral-600">No uploads yet.</p>
        ) : (
          <ul className="divide-y divide-neutral-100 overflow-hidden rounded-2xl border border-neutral-200 bg-white" aria-label="Uploads">
            {jobs.map((j) => (
              <li key={j.id} className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:gap-4">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{j.restaurantName}</p>
                  <p className="truncate text-sm text-neutral-500" title={j.fileName}>
                    {j.fileName}
                  </p>
                  {j.status === "FAILED" && j.error && <p className="text-sm text-red-600">{j.error}</p>}
                  {j.status === "READY" && j.check === "warnings" && (
                    <p className="text-sm text-amber-700">
                      ⚠ {j.warnings} {j.warnings === 1 ? "dish needs" : "dishes need"} a price
                    </p>
                  )}
                  {j.status === "READY" && j.check === "has-menu" && <p className="text-sm text-neutral-500">Restaurant already has a menu: choose add or replace</p>}
                  {j.status === "READY" && j.check === "clean" && <p className="text-sm text-green-700">✓ Every dish has a price</p>}
                </div>
                <StatusChip job={j} />
                <div className="flex items-center gap-2">
                  {j.status === "READY" && (
                    <Link href={restaurantPath(j.restaurantId, "menu", { review: j.id })} className="rounded-full bg-brand px-4 py-1.5 text-sm font-semibold text-white hover:bg-brand-dark">
                      Review
                    </Link>
                  )}
                  {j.status === "APPLIED" && (
                    <Link href={restaurantPath(j.restaurantId)} className="text-sm font-semibold text-brand">
                      Open restaurant
                    </Link>
                  )}
                  {j.status === "FAILED" && (
                    <button type="button" onClick={() => retryJob(j.id).then(refresh)} className="rounded-full border border-neutral-300 px-4 py-1.5 text-sm font-semibold hover:bg-neutral-50">
                      Try again
                    </button>
                  )}
                  {(j.status === "READY" || j.status === "FAILED") && (
                    <button type="button" onClick={() => dismissJob(j.id).then(refresh)} className="text-sm font-medium text-neutral-500 hover:text-red-600" aria-label={`Dismiss ${j.fileName}`}>
                      Dismiss
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function StatusChip({ job }: { job: JobRow }) {
  const map: Record<JobRow["status"], [string, string]> = {
    QUEUED: ["Waiting", "bg-neutral-100 text-neutral-700"],
    READING: ["Reading…", "bg-blue-50 text-blue-700"],
    READY: [`Ready to review · ${job.dishes} dishes`, "bg-amber-50 text-amber-800"],
    FAILED: ["Failed", "bg-red-50 text-red-700"],
    APPLIED: [`Added · ${job.dishes} dishes`, "bg-green-50 text-green-700"],
    DISMISSED: ["Dismissed", "bg-neutral-100 text-neutral-500"],
  };
  const [text, cls] = map[job.status];
  return (
    <span className={cx("inline-flex w-fit items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold whitespace-nowrap", cls)} data-testid="job-status">
      {ACTIVE.has(job.status) && <Spinner className="h-3 w-3" />}
      {text}
    </span>
  );
}
