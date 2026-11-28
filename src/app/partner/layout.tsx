import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Clock, ShieldAlert, ShoppingBag, XCircle } from "lucide-react";
import { getCurrentUser } from "@/server/auth/session";
import { partnerContextOf } from "@/server/auth/guards";
import { getCart } from "@/server/services/cart";
import { logoutAction } from "@/app/actions/auth";
import { PartnerSidebar, type PartnerNavItem } from "@/components/partner/sidebar";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Logo } from "@/components/brand/logo";
import { PARTNER_ROLE_LABEL, PARTNER_STATUS_LABEL } from "@/domain/partner/labels";
import { formatDate } from "@/lib/format";
import { IS_DEMO_ENV, divisionName } from "@/config/brand";

export const metadata: Metadata = { title: { default: `${divisionName("pro")} – partnerportál`, template: `%s | ${divisionName("pro")}` }, robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

function Frame({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col bg-paper">
      <header className="border-b border-line bg-white/70">
        <div className="container-page flex h-16 items-center justify-between">
          <Link href="/" aria-label="Kezdőlap"><Logo division="pro" /></Link>
          <form action={logoutAction}><button className="text-sm text-muted hover:text-ink">Kilépés</button></form>
        </div>
      </header>
      <main id="tartalom" className="container-page flex flex-1 items-start justify-center py-14 md:py-20"><div className="w-full max-w-2xl">{children}</div></main>
    </div>
  );
}

export default async function PartnerLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();
  if (!user) redirect("/belepes?next=/partner");

  if (user.kind === "STAFF")
    return (
      <Frame>
        <div className="space-y-4 rounded-[var(--radius-xl)] border border-line bg-white/80 p-8">
          <p className="eyebrow">Partneri portál</p>
          <h1 className="text-3xl">Munkatársi fiókkal van belépve</h1>
          <p className="text-muted">A partneri portál a B2B partnerek ügyintézőinek felülete. A partnereket és jóváhagyásukat az adminban kezelheti.</p>
          <div className="flex flex-wrap gap-2"><ButtonLink href="/admin/partnerek">B2B partnerek az adminban</ButtonLink><ButtonLink href="/admin" variant="outline">Admin</ButtonLink></div>
        </div>
      </Frame>
    );

  if (user.kind !== "PARTNER")
    return (
      <Frame>
        <div className="space-y-4 rounded-[var(--radius-xl)] border border-line bg-white/80 p-8">
          <p className="eyebrow">Partneri portál</p>
          <h1 className="text-3xl">Ez a felület partneri fiókhoz tartozik</h1>
          <p className="text-muted">Lakossági fiókkal van belépve. Ha cége nevében vásárolna partneri árakon, regisztráljon partnerként (külön e-mail címmel).</p>
          <div className="flex flex-wrap gap-2"><ButtonLink href="/partnereknek">A partnerprogramról</ButtonLink><ButtonLink href="/fiokom" variant="outline">Fiókom</ButtonLink></div>
        </div>
      </Frame>
    );

  const ctx = partnerContextOf(user);
  if (!ctx) {
    const m = user.partnerMembers[0];
    const status = m?.businessAccount.status ?? "PENDING";
    const Icon = status === "PENDING" ? Clock : status === "REJECTED" ? XCircle : ShieldAlert;
    return (
      <Frame>
        <div className="space-y-5 rounded-[var(--radius-xl)] border border-line bg-white/80 p-8">
          <Icon className={status === "PENDING" ? "size-10 text-amber" : "size-10 text-rust"} aria-hidden />
          <p className="eyebrow">Partneri fiók</p>
          <h1 className="text-3xl">{m ? m.businessAccount.companyName : "Nincs hozzárendelt cég"}</h1>
          <p><Badge tone={status === "PENDING" ? "warning" : "danger"}>{PARTNER_STATUS_LABEL[status]}</Badge></p>
          {!m && <p className="text-muted">Fiókjához jelenleg nem tartozik partnercég. Ha korábban ügyintéző volt, a cég adminisztrátora eltávolíthatta – kérje újbóli felvételét.</p>}
          {m && status === "PENDING" && (
            <>
              <p className="text-muted">Köszönjük a regisztrációt! Munkatársunk ellenőrzi a cégadatokat, és jellemzően 1–2 munkanapon belül jóváhagyja a fiókot. Erről e-mailben értesítjük.</p>
              <ul className="list-disc space-y-1 pl-5 text-sm text-graphite">
                <li>Addig a webshopban lakossági (bruttó) árakat lát, és lakossági feltételekkel rendelhet.</li>
                <li>Jóváhagyás után itt éri el a partneri árlistát, a gyorsrendelést és az ügyintézőket.</li>
              </ul>
            </>
          )}
          {m && status === "REJECTED" && <p className="text-muted">A partneri regisztrációt nem tudtuk jóváhagyni. Ha úgy gondolja, tévedés történt, vagy kiegészítené a cégadatokat, keressen minket – a webshopban lakossági feltételekkel továbbra is vásárolhat.</p>}
          {m && status === "SUSPENDED" && <p className="text-muted">A partneri fiók átmenetileg fel van függesztve, ezért a partneri árak és a portál nem érhetők el. Kérjük, vegye fel a kapcsolatot munkatársainkkal.</p>}
          <div className="flex flex-wrap gap-2 pt-2"><ButtonLink href="/termekek">Tovább a webshopba</ButtonLink><ButtonLink href="/fiokom" variant="outline">Fiókom</ButtonLink></div>
        </div>
      </Frame>
    );
  }

  const cart = await getCart();
  const cartCount = cart?.items.reduce((s, i) => s + i.quantity, 0) ?? 0;
  const items: PartnerNavItem[] = [
    { href: "/partner", label: "Áttekintés", icon: "LayoutDashboard" },
    { href: "/partner/gyorsrendeles", label: "Gyorsrendelés", icon: "Zap" },
    { href: "/partner/rendelesek", label: "Rendelések", icon: "Package" },
    { href: "/partner/arlista", label: "Árlista", icon: "Tags" },
    { href: "/partner/dokumentumok", label: "Dokumentumok", icon: "ScrollText" },
    ...(ctx.role === "ADMIN" ? [{ href: "/partner/ugyintezok", label: "Ügyintézők", icon: "Users" as const }] : []),
    { href: "/partner/ceg", label: "Cégadatok", icon: "Building2" },
  ];
  return (
    <div className="min-h-dvh bg-paper">
      <PartnerSidebar items={items} company={ctx.companyName} roleLabel={PARTNER_ROLE_LABEL[ctx.role]} />
      <div className="lg:pl-64">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-end gap-3 border-b border-line bg-paper/90 pr-4 pl-16 backdrop-blur md:pr-8 lg:pl-8">
          {IS_DEMO_ENV && <Badge tone="demo" className="hidden sm:inline-flex">Fejlesztői környezet – demó adatok</Badge>}
          <span className="hidden text-sm text-muted md:inline">{user.name}{user.lastLoginAt ? ` · utolsó belépés ${formatDate(user.lastLoginAt)}` : ""}</span>
          <Link href="/kosar" className="relative flex size-9 items-center justify-center rounded-full hover:bg-ink/5" aria-label={`Kosár, ${cartCount} tétel`}>
            <ShoppingBag className="size-[1.1rem]" aria-hidden />
            {cartCount > 0 && <span className="absolute -top-0.5 -right-0.5 flex min-w-5 items-center justify-center rounded-full bg-oak-dark px-1 text-[0.68rem] font-semibold text-white tabular">{cartCount}</span>}
          </Link>
          <Link href="/" className="link text-sm">Webshop</Link>
          <form action={logoutAction}><button className="text-sm text-muted hover:text-ink">Kilépés</button></form>
        </header>
        <main id="tartalom" className="px-4 py-6 md:px-8 md:py-8">{children}</main>
      </div>
    </div>
  );
}
