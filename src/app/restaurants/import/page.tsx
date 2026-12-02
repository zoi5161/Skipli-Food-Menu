import type { Metadata } from "next";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { PageLoading } from "@/components/page-loading";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { isStaff } from "@/lib/restaurant";
import { duplicateKey } from "@/lib/studio/restaurant-csv";
import { ImportCsv } from "./import-csv";

export const metadata: Metadata = { title: "Import restaurants · Skipli Menu" };

async function Gate() {
  const user = await requireUser();
  if (!isStaff(user)) notFound();
  // Quán đã có (tên + thành phố): màn hình xem trước báo "Already in Studio" thay vì "Ready"
  const existing = await db.restaurant.findMany({ select: { name: true, city: true } });
  return <ImportCsv existingKeys={existing.map((r) => duplicateKey(r.name, r.city))} />;
}

export default function ImportPage() {
  return (
    <main className="flex-1 px-4 py-6 sm:px-8 sm:py-8">
      <Suspense fallback={<PageLoading label="Loading…" />}>
        <Gate />
      </Suspense>
    </main>
  );
}
