"use client";

import { useState, useTransition } from "react";
import { CopyButton } from "@/components/copy-button";
import { Spinner } from "@/components/page-loading";
import { inputClass } from "@/components/ui";
import { inviteOwner, removeOwner } from "./owner-actions";

// Ô "Restaurant owner" ở Overview (chỉ nhân viên thấy): mời chủ quán tự sửa giá, bật/tắt món.
// Đã mời thì hiện email chủ quán, nút gỡ quyền.
export function OwnerCard({ ownerEmail, restaurantName }: { ownerEmail: string | null; restaurantName: string }) {
  const [email, setEmail] = useState("");
  const [owner, setOwner] = useState(ownerEmail);
  const [note, setNote] = useState<{ text: string; link?: string; error?: boolean } | null>(null);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [pending, start] = useTransition();

  function invite(e: React.FormEvent) {
    e.preventDefault();
    setNote(null);
    start(async () => {
      const r = await inviteOwner(email).catch(() => ({ ok: false as const, error: "Could not reach the server. Check your connection and try again." }));
      if (!r.ok) return setNote({ text: r.error, error: true });
      setOwner(r.email);
      setEmail("");
      setNote(
        r.emailed
          ? { text: `Invite sent to ${r.email}. They sign in with this email and only see ${restaurantName}.` }
          : { text: `${r.email} can now sign in, but the invite email couldn't be sent. Send them this link:`, link: r.loginUrl },
      );
    });
  }

  function remove() {
    setConfirmRemove(false);
    setNote(null);
    start(async () => {
      const r = await removeOwner().catch(() => ({ ok: false as const, error: "Could not reach the server. Check your connection and try again." }));
      if (!r.ok) return setNote({ text: r.error, error: true });
      setOwner(null);
      setNote({ text: "Owner access removed." });
    });
  }

  return (
    <section className="rounded-2xl border border-neutral-200 bg-white p-5" aria-labelledby="owner-title">
      <h2 id="owner-title" className="text-xs font-medium tracking-wider text-neutral-500 uppercase">
        Restaurant owner
      </h2>
      {owner ? (
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-green-50 text-sm font-bold text-green-700 uppercase" aria-hidden>
            {owner[0]}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold" data-testid="owner-email">
              {owner}
            </p>
            <p className="text-sm text-neutral-500">Can change prices, sold out and hidden dishes. Every price change is in Menu → History.</p>
          </div>
          {confirmRemove ? (
            <span className="flex items-center gap-2 text-sm">
              Remove access?
              <button type="button" onClick={remove} disabled={pending} className="rounded-full bg-red-600 px-3 py-1.5 font-semibold text-white hover:bg-red-700">
                Remove
              </button>
              <button type="button" onClick={() => setConfirmRemove(false)} className="rounded-full border border-neutral-300 px-3 py-1.5 font-semibold">
                Keep
              </button>
            </span>
          ) : (
            <button type="button" onClick={() => setConfirmRemove(true)} disabled={pending} className="text-sm font-semibold text-neutral-500 hover:text-red-700">
              Remove access
            </button>
          )}
        </div>
      ) : (
        <>
          <p className="mt-2 text-sm text-neutral-600">Let the owner change prices and mark dishes sold out themselves. Their changes reach the online menu and Skipli Now right away.</p>
          <form onSubmit={invite} className="mt-3 flex flex-col gap-2 sm:flex-row" aria-label="Invite the owner">
            <label htmlFor="owner-email" className="sr-only">
              Owner email
            </label>
            <input
              id="owner-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="owner@restaurant.com"
              autoComplete="off"
              className={`${inputClass} sm:flex-1`}
            />
            <button type="submit" disabled={pending} className="inline-flex items-center justify-center gap-2 rounded-full bg-brand px-5 py-2.5 text-sm font-semibold whitespace-nowrap text-white hover:bg-brand-dark disabled:opacity-60">
              {pending && <Spinner className="h-4 w-4" />}
              Invite owner
            </button>
          </form>
        </>
      )}
      {note && (
        <div role={note.error ? "alert" : "status"} className={`mt-3 rounded-xl px-3 py-2 text-sm ${note.error ? "bg-red-50 text-red-700" : "bg-green-50 text-green-800"}`}>
          <p>{note.text}</p>
          {note.link && (
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <code className="rounded bg-white px-2 py-1 text-xs break-all text-neutral-700">{note.link}</code>
              <CopyButton text={note.link} label="Copy link" />
            </div>
          )}
        </div>
      )}
    </section>
  );
}
