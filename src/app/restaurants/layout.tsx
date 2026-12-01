import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { Brand } from "@/components/brand";
import { requireUser } from "@/lib/auth";
import { isStaff } from "@/lib/restaurant";
import { signOutAction } from "./actions";
import { RefreshButton } from "./refresh-button";
import { StudioNav } from "./studio-nav";

// Khung chung của Studio: thanh trên cùng (Restaurants · Bulk upload · Import CSV) cho nhân viên Skipli.
// Phần đọc phiên đăng nhập nằm trong <Suspense> để khung trang hiện ngay.
async function TopLinks({ variant }: { variant: "bar" | "row" }) {
  const user = await requireUser();
  return <StudioNav staff={isStaff(user)} variant={variant} />;
}

/** Ai đang đăng nhập (máy tính): email + nhãn "Staff". */
async function Account() {
  const user = await requireUser();
  return (
    <span className="hidden items-center gap-2 lg:flex" title={user.email}>
      <span className="flex h-7 w-7 items-center justify-center rounded-full bg-brand-soft text-xs font-bold text-brand uppercase" aria-hidden>
        {user.email[0]}
      </span>
      <span className="max-w-[200px] truncate text-sm text-neutral-600">{user.email}</span>
      {isStaff(user) && <span className="rounded-full bg-neutral-900 px-2 py-0.5 text-[10px] font-semibold tracking-wider text-white uppercase">Staff</span>}
    </span>
  );
}

export default function StudioLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-full flex-1 flex-col">
      <header className="sticky top-0 z-30 border-b border-neutral-200 bg-white">
        <div className="flex h-14 items-center gap-3 px-4 sm:px-6">
          <Link href="/restaurants" className="shrink-0" aria-label="Skipli Menu studio">
            <Brand size="sm" />
          </Link>
          <span className="hidden h-5 w-px bg-neutral-200 md:block" />
          <Suspense fallback={<span className="hidden h-4 w-40 animate-pulse rounded bg-neutral-100 md:block" />}>
            <TopLinks variant="bar" />
          </Suspense>
          <div className="ml-auto flex items-center gap-3">
            <Suspense fallback={null}>
              <Account />
            </Suspense>
            <RefreshButton />
          </div>
          <form action={signOutAction}>
            <button type="submit" className="text-sm font-medium whitespace-nowrap text-neutral-500 hover:text-neutral-900">
              Sign out
            </button>
          </form>
        </div>
        <Suspense fallback={<div className="h-10 md:hidden" />}>
          <TopLinks variant="row" />
        </Suspense>
      </header>
      {children}
    </div>
  );
}
