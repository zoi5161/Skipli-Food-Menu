import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { AuthCard } from "@/components/auth-card";
import { getCurrentUser, normalizeEmail } from "@/lib/auth";
import { homeFor } from "@/lib/legacy-redirect";
import { restaurantPath } from "@/lib/restaurant-path";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in · Skipli Menu" };

// Đã đăng nhập thì vào thẳng Studio (nhân viên → danh sách quán, chủ quán → quán của mình).
// Riêng link mời có ?email= của người khác: vẫn hiện ô đăng nhập để đổi tài khoản.
async function SignedInRedirect({ searchParams }: { searchParams: PageProps<"/login">["searchParams"] }) {
  const [user, sp] = await Promise.all([getCurrentUser(), searchParams]);
  const invited = typeof sp.email === "string" ? normalizeEmail(sp.email) : null;
  if (user && (!invited || invited === user.email)) redirect(await homeFor(user, (id) => restaurantPath(id)));
  return null;
}

export default function LoginPage(props: PageProps<"/login">) {
  return (
    <AuthCard title="Sign in" subtitle="Manage your restaurant's online menu.">
      <Suspense>
        <SignedInRedirect searchParams={props.searchParams} />
        <LoginForm />
      </Suspense>
    </AuthCard>
  );
}
