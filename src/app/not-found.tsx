import Link from "next/link";
import { Brand } from "@/components/brand";

// Trang "không tìm thấy" chung: link sai, quán đã xoá hoặc không có quyền xem.
export default function NotFound() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-6 px-4 py-16 text-center">
      <Brand />
      <div className="space-y-2">
        <p className="text-sm font-semibold tracking-wider text-brand uppercase">Page not found</p>
        <h1 className="text-3xl font-semibold tracking-tight">We couldn’t find that page</h1>
        <p className="max-w-md text-neutral-600">The link may be wrong, or the restaurant was removed. Check the address, or go back to the restaurant list.</p>
      </div>
      <Link href="/restaurants" className="rounded-full bg-brand px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-dark">
        Back to restaurants
      </Link>
    </main>
  );
}
