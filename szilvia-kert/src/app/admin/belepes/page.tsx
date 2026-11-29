import { redirect } from "next/navigation";
import { adminEnabled, isAdmin } from "@/server/admin-auth";
import { LoginForm } from "./login-form";

export default async function LoginPage() {
  if (await isAdmin()) redirect("/admin");
  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center px-5">
      <h1 className="font-display text-3xl">Ajánlatkérések</h1>
      {adminEnabled() ? <LoginForm /> : <p className="mt-4 text-ink-soft">Az admin felület nincs bekapcsolva. Állítsa be az ADMIN_PASSWORD (min. 12 karakter) és a SESSION_SECRET (min. 32 karakter) környezeti változót.</p>}
    </main>
  );
}
