import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { LogOut } from "lucide-react";
import { getCurrentUser } from "@/server/auth/session";
import { logoutAction } from "@/app/actions/auth";
import { AccountNav } from "@/components/account/account-nav";

export const metadata: Metadata = { title: { default: "Fiókom", template: "%s | Fiókom" }, robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function AccountLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();
  if (!user) redirect("/belepes?next=/fiokom");
  return (
    <div className="container-page py-8 md:py-12">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4 md:mb-10">
        <div>
          <p className="eyebrow">Fiókom</p>
          <p className="mt-1 font-display text-2xl md:text-3xl">{user.name}</p>
          <p className="text-sm text-muted">{user.email}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-sm">
          {user.kind === "PARTNER" && <Link href="/partner" className="rounded-full border border-line px-3.5 py-1.5 hover:border-ink">Partneri portál</Link>}
          {user.kind === "STAFF" && <Link href="/admin" className="rounded-full border border-line px-3.5 py-1.5 hover:border-ink">Admin</Link>}
          <form action={logoutAction}>
            <button className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-muted hover:bg-ink/5 hover:text-ink"><LogOut className="size-4" aria-hidden />Kilépés</button>
          </form>
        </div>
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 md:grid-cols-[13rem_minmax(0,1fr)] md:gap-10">
        <aside className="min-w-0"><AccountNav /></aside>
        <div className="min-w-0">{children}</div>
      </div>
    </div>
  );
}
