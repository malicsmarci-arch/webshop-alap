import Link from "next/link";
import { ArrowRight, Package, Users, Zap } from "lucide-react";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { DemoBadge, Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { PageHeader, Stat } from "@/components/ui/misc";
import { OrderStatusBadge } from "@/components/account/status-badges";
import { partnerDashboard } from "@/server/services/partner";
import { partnerCan } from "@/domain/auth/permissions";
import { PARTNER_ROLE_LABEL, PARTNER_TYPE_LABEL } from "@/domain/partner/labels";
import { formatDate, formatHuf } from "@/lib/format";
import { partnerPageContext } from "./context";
import { DivisionTag } from "@/components/brand/logo";
import { divisionName } from "@/config/brand";

export const metadata = { title: { absolute: `Áttekintés | ${divisionName("pro")}` } };

export default async function PartnerDashboardPage() {
  const ctx = await partnerPageContext();
  if (!ctx) return null;
  const d = await partnerDashboard(ctx);
  const a = d.account;
  return (
    <div className="space-y-8">
      <PageHeader eyebrow={<DivisionTag division="pro" className="text-muted" />} title={a.companyName} description={<span className="flex flex-wrap items-center gap-2 text-base">{PARTNER_TYPE_LABEL[a.type]} · {PARTNER_ROLE_LABEL[ctx.role]} szerepkör {a.isDemo && <DemoBadge />}</span>} actions={partnerCan(ctx.role, "order") ? <><ButtonLink href="/partner/gyorsrendeles"><Zap className="size-4" aria-hidden />Gyorsrendelés</ButtonLink><ButtonLink href="/termekek" variant="outline">Webshop</ButtonLink></> : <ButtonLink href="/partner/arlista" variant="outline">Árlista</ButtonLink>} />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Árlista" value={<span className="text-lg">{a.priceList?.name ?? "Alap partneri"}</span>} hint={a.priceList ? (a.priceList.defaultDiscountPct ? `Alapkedvezmény: ${a.priceList.defaultDiscountPct}%` : "Tételes partneri árak") : "Egyedi árlista még nincs hozzárendelve"} />
        <Stat label="Fizetési feltétel" value={<span className="text-lg">{a.paymentTermsDays > 0 ? `${a.paymentTermsDays} napos átutalás` : "Előre fizetés"}</span>} hint={a.approvedAt ? `Jóváhagyva: ${formatDate(a.approvedAt)}` : undefined} />
        <Stat label="Rendelések" value={d.counts.orders} />
        <Stat label="Ügyintézők" value={d.counts.members} />
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader className="flex items-center justify-between"><CardTitle className="flex items-center gap-2"><Package className="size-4 text-oak-dark" aria-hidden />Legutóbbi rendelések</CardTitle><Link className="link text-sm" href="/partner/rendelesek">Összes</Link></CardHeader>
          <CardBody>
            {d.orders.length === 0 ? <p className="text-sm text-muted">Még nincs rendelés.</p> : (
              <ul className="divide-y divide-line">
                {d.orders.map((o) => (
                  <li key={o.id}><Link href={`/partner/rendelesek/${o.number}`} className="flex items-center justify-between gap-3 py-2.5 text-sm hover:text-oak-dark"><span><span className="font-medium tabular">{o.number}</span><span className="block text-xs text-muted">{formatDate(o.placedAt)}</span></span><span className="text-right"><OrderStatusBadge status={o.status} /><span className="block tabular">{formatHuf(o.itemsNet - o.discountNet)} + ÁFA</span></span></Link></li>
                ))}
              </ul>
            )}
          </CardBody>
        </Card>
        <Card className="bg-oak-light/40">
          <CardHeader><CardTitle>Gyors műveletek</CardTitle></CardHeader>
          <CardBody>
            <ul className="grid gap-2 text-sm sm:grid-cols-2">
              {[
                partnerCan(ctx.role, "order") && { href: "/partner/gyorsrendeles", label: "Rendelés cikkszám alapján" },
                { href: "/partner/arlista", label: "Partneri árlista" },
                { href: "/termekek", label: "Webshop" },
                partnerCan(ctx.role, "manage_members") && { href: "/partner/ugyintezok", label: "Ügyintézők kezelése" },
              ].filter((x): x is { href: string; label: string } => !!x).map((l) => (
                <li key={l.href}><Link href={l.href} className="flex items-center justify-between rounded-[var(--radius-md)] bg-white/80 px-3 py-2.5 hover:bg-white">{l.label}<ArrowRight className="size-3.5" aria-hidden /></Link></li>
              ))}
            </ul>
            {ctx.role === "VIEWER" && <p className="mt-3 flex items-center gap-2 text-xs text-muted"><Users className="size-3.5" aria-hidden />Megtekintő szerepkörrel rendelni nem tud – kérje a cég adminisztrátorát.</p>}
            <p className="mt-3"><Badge tone="neutral">{PARTNER_ROLE_LABEL[ctx.role]}</Badge></p>
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
