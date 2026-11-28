import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { ShieldAlert } from "lucide-react";
import { staffCan, type StaffRole } from "@/domain/auth/permissions";
import { getCurrentUser, getSessionContext } from "@/server/auth/session";
import { logoutAction } from "@/app/actions/auth";
import { AdminSidebar } from "@/components/admin/sidebar";
import { ADMIN_NAV } from "@/components/admin/nav";
import { Badge } from "@/components/ui/badge";
import { BRAND } from "@/config/brand";

export const metadata: Metadata = { title: { default: `${BRAND.name} Admin`, template: `%s | ${BRAND.name} Admin` }, robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

const ROLE_LABEL: Record<StaffRole, string> = { OWNER: "Tulajdonos", ADMIN: "Adminisztrátor", SALES: "Értékesítés", WAREHOUSE: "Raktár", CONTENT: "Tartalom" };

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();
  if (!user) redirect("/belepes?next=/admin");
  if (user.kind !== "STAFF" || !user.staffRole) redirect("/");
  const role = user.staffRole as StaffRole;
  // a modulhoz tartozó jogosultság (leghosszabb illeszkedő menüpont) – a tényleges védelem az oldalakban/actionökben van
  const path = (await headers()).get("x-pathname") ?? "/admin";
  // második faktor: igazolatlan munkamenet nem lát admin oldalt (a requireStaff az actionöket is védi)
  const ctx = await getSessionContext();
  if (!ctx || !ctx.mfa.verified) redirect(`${ctx?.mfa.enabled ? "/belepes/ketlepcsos" : "/belepes/ketlepcsos/beallitas"}?next=${encodeURIComponent(path)}`);
  const item = ADMIN_NAV.flatMap((g) => g.items).filter((i) => (i.href === "/admin" ? path === "/admin" : path === i.href || path.startsWith(i.href + "/"))).sort((a, b) => b.href.length - a.href.length)[0];
  const forbidden = !!item && item.href !== "/admin" && !staffCan(role, item.perm);
  const groups = ADMIN_NAV.map((g) => ({ ...g, items: g.items.filter((i) => staffCan(role, i.perm)) })).filter((g) => g.items.length);
  return (
    <div className="min-h-dvh bg-paper">
      <AdminSidebar groups={groups} />
      <div className="lg:pl-64">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-end gap-3 border-b border-line bg-paper/90 pr-4 pl-16 backdrop-blur md:pr-8 lg:pl-8">
          <Badge tone="demo">Fejlesztői környezet – demó adatok</Badge>
          <span className="hidden text-sm text-muted sm:inline">{user.name} · {ROLE_LABEL[role]}</span>
          <Link href="/admin/biztonsag" className="text-sm link">Biztonság</Link>
          <Link href="/" className="text-sm link">Webshop</Link>
          <form action={logoutAction}><button className="text-sm text-muted hover:text-ink">Kilépés</button></form>
        </header>
        <main id="tartalom" className="px-4 py-6 md:px-8 md:py-8">
          {forbidden ? (
            <div className="mx-auto max-w-lg py-16 text-center">
              <ShieldAlert className="mx-auto size-10 text-amber" aria-hidden />
              <h1 className="mt-4 text-3xl">Nincs jogosultsága ehhez a modulhoz</h1>
              <p className="mt-2 text-muted">A szerepköréhez ez a funkció nem tartozik. Ha szüksége van rá, kérje a tulajdonostól.</p>
              <Link href="/admin" className="link mt-6 inline-block text-sm">Vissza az adminba</Link>
            </div>
          ) : children}
        </main>
      </div>
    </div>
  );
}
