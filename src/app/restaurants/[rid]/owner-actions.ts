"use server";

// Mời chủ quán tự sửa menu: nhân viên nhập email chủ quán, quán chuyển sang đứng tên người đó.
// Chủ quán đăng nhập bằng email này (link đăng nhập như bình thường) và chỉ thấy quán của mình.
// Nhân viên Skipli vẫn thấy và sửa được mọi quán.

import { refresh } from "next/cache";
import { z } from "zod";
import { normalizeEmail } from "@/lib/auth";
import { db } from "@/lib/db";
import { ownerInviteEmail, sendEmail } from "@/lib/email";
import { isStaff, requireRestaurant } from "@/lib/restaurant";
import { appUrl } from "@/lib/site-url";
import { isStaffEmail } from "@/lib/staff";

export type OwnerResult = { ok: true; email: string; emailed: boolean; loginUrl: string } | { ok: false; error: string };

async function requireStaffRestaurant() {
  const ctx = await requireRestaurant();
  if (!isStaff(ctx.user)) throw new Error("USER:Only the Skipli team can do this");
  return ctx;
}

const fail = (e: unknown): { ok: false; error: string } => ({
  ok: false,
  error: e instanceof z.ZodError ? "Enter a valid email address" : e instanceof Error && e.message.startsWith("USER:") ? e.message.slice(5) : "Could not save. Please try again.",
});

export async function inviteOwner(rawEmail: string): Promise<OwnerResult> {
  try {
    const { restaurant } = await requireStaffRestaurant();
    const email = normalizeEmail(z.string().trim().email().max(200).parse(rawEmail));
    if (isStaffEmail(email)) throw new Error("USER:This is a Skipli team email. Enter the restaurant owner's email.");
    const owner = await db.user.upsert({ where: { email }, update: {}, create: { email }, select: { id: true } });
    await db.restaurant.update({ where: { id: restaurant.id }, data: { ownerId: owner.id } });
    const loginUrl = `${appUrl()}/login?email=${encodeURIComponent(email)}`;
    const sent = await sendEmail({ to: email, ...ownerInviteEmail(restaurant.name, loginUrl) });
    refresh();
    return { ok: true, email, emailed: sent.ok, loginUrl };
  } catch (e) {
    return fail(e);
  }
}

/** Gỡ quyền chủ quán: quán quay về đứng tên nhân viên đang thao tác. */
export async function removeOwner(): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const { restaurant, user } = await requireStaffRestaurant();
    await db.restaurant.update({ where: { id: restaurant.id }, data: { ownerId: user.id } });
    refresh();
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}
