import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentUser, getSessionContext } from "@/server/auth/session";
import { MfaVerifyForm } from "@/components/forms/mfa-forms";

export const metadata: Metadata = { title: "Kétlépcsős belépés", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function MfaVerifyPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  const user = await getCurrentUser();
  const ctx = await getSessionContext();
  if (!user || !ctx) redirect(`/belepes?next=${encodeURIComponent(next ?? "/admin")}`);
  if (!ctx.mfa.required || ctx.mfa.verified) redirect(next && next.startsWith("/") && !next.startsWith("//") ? next : "/admin");
  if (!ctx.mfa.enabled) redirect(`/belepes/ketlepcsos/beallitas?next=${encodeURIComponent(next ?? "/admin")}`);
  return (
    <div className="container-page grid max-w-5xl gap-10 py-14 md:grid-cols-2">
      <div className="space-y-3">
        <p className="eyebrow">Munkatársi belépés</p>
        <h1 className="text-4xl">Kétlépcsős belépés</h1>
        <p className="text-muted">Nyissa meg a hitelesítő alkalmazást (pl. Google Authenticator, Microsoft Authenticator, 1Password), és írja be a {user.email} fiókhoz tartozó, éppen látható kódot.</p>
      </div>
      <div className="rounded-[var(--radius-xl)] border border-line bg-white/80 p-6 md:p-8"><MfaVerifyForm next={next} /></div>
    </div>
  );
}
