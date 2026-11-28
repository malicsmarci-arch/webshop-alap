import type { Metadata } from "next";
import Link from "next/link";
import { AlertTriangle } from "lucide-react";
import { hasPerm, requireStaff } from "@/server/auth/guards";
import { redirect } from "next/navigation";
import { BRAND } from "@/config/brand";
import { getCurrentUser } from "@/server/auth/session";
import { ADMIN_NAV } from "@/components/admin/nav";
import { getDashboard } from "@/server/services/admin/dashboard";
import { periodStart, type FunnelStep } from "@/domain/reporting/metrics";
import { ORDER_STATUS_LABEL, type OrderStatus } from "@/domain/orders/status";
import { PageHeader, Stat, Table } from "@/components/ui/misc";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { DemoBadge } from "@/components/ui/badge";
import { Notice } from "@/components/ui/notice";
import { formatHuf } from "@/lib/format";
import { cn } from "@/lib/cn";

export const metadata: Metadata = { title: { absolute: `Vezetői dashboard | ${BRAND.name} Admin` } };

const PERIOD_LABEL = { "30": "30 nap", "90": "90 nap", "365": "1 év", osszes: "Teljes időszak" } as const;

function Funnel({ steps, caption }: { steps: FunnelStep[]; caption: string }) {
  const max = Math.max(1, ...steps.map((s) => s.count));
  return (
    <table className="w-full text-sm">
      <caption className="sr-only">{caption}</caption>
      <thead className="sr-only"><tr><th scope="col">Lépés</th><th scope="col">Események</th><th scope="col">Előző lépéshez</th></tr></thead>
      <tbody>
        {steps.map((s) => (
          <tr key={s.name} className="align-middle">
            <th scope="row" className="w-36 py-1.5 pr-3 text-left font-normal text-graphite">{s.label}</th>
            <td className="py-1.5">
              <div className="flex items-center gap-2" title={`${s.label}: ${s.count} esemény${s.fromStartPct !== null ? `, az első lépés ${s.fromStartPct}%-a` : ""}`}>
                <div className="h-5 flex-1 rounded-sm bg-paper-2">
                  <div className="h-5 rounded-r-[4px] bg-oak" style={{ width: `${Math.max(1.5, (s.count / max) * 100)}%` }} />
                </div>
                <span className="w-12 text-right tabular text-ink">{s.count}</span>
              </div>
            </td>
            <td className="w-24 py-1.5 pl-3 text-right text-xs tabular text-muted">{s.fromPrevPct === null ? "" : `${s.fromPrevPct.toLocaleString("hu-HU")}% ↓`}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function CountList({ rows, empty }: { rows: Array<{ label: string; count: number; extra?: string }>; empty: string }) {
  if (!rows.length) return <p className="text-sm text-muted">{empty}</p>;
  return (
    <ul className="divide-y divide-line text-sm">
      {rows.map((r) => (
        <li key={r.label} className="flex items-center justify-between gap-3 py-2">
          <span className="text-graphite">{r.label}</span>
          <span className="tabular"><strong className="font-medium">{r.count}</strong>{r.extra && <span className="ml-2 text-xs text-muted">{r.extra}</span>}</span>
        </li>
      ))}
    </ul>
  );
}

export default async function AdminDashboardPage({ searchParams }: { searchParams: Promise<{ idoszak?: string }> }) {
  // dashboard-jog nélküli szerepkör (pl. szerelő) az első elérhető moduljára kerül
  const current = await getCurrentUser();
  if (!hasPerm(current, "dashboard:read")) {
    const target = ADMIN_NAV.flatMap((g) => g.items).find((i) => i.href !== "/admin" && hasPerm(current, i.perm));
    if (target) redirect(target.href);
  }
  const user = await requireStaff("dashboard:read");
  const sp = await searchParams;
  const { key, since } = periodStart(sp.idoszak, new Date());
  const d = await getDashboard(since);
  const pct = (v: number | null) => (v === null ? "n/a" : `${v.toLocaleString("hu-HU")} %`);
  const link = (perm: Parameters<typeof hasPerm>[1], href: string, label: string) => (hasPerm(user, perm) ? <Link href={href} className="link text-sm">{label}</Link> : null);

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Áttekintés"
        title="Vezetői dashboard"
        description="Árbevétel, rendelések, ajánlatok, kivitelezések, konverzió, fedezet, készlet és beszerzés egy helyen."
        actions={
          <nav aria-label="Időszak" className="flex shrink-0 gap-1 rounded-full border border-line bg-white/70 p-1">
            {(Object.keys(PERIOD_LABEL) as Array<keyof typeof PERIOD_LABEL>).map((k) => (
              <Link key={k} href={k === "90" ? "/admin" : `/admin?idoszak=${k}`} aria-current={k === key ? "page" : undefined} className={cn("rounded-full px-3.5 py-1.5 text-sm whitespace-nowrap transition-colors", k === key ? "bg-ink text-paper" : "text-muted hover:text-ink")}>{PERIOD_LABEL[k]}</Link>
            ))}
          </nav>
        }
      />
      <Notice kind="demo" title="DEMÓ / TESZT adatok">
        Minden szám fejlesztői környezetből származik: {d.dataFlags.totalOrders} rendelésből {d.dataFlags.testOrDemo} teszt- vagy demórendelés{d.dataFlags.allSynthetic ? " (100%)" : ""}; az analitikai események TESZT jelölésűek, a bekerülési árak DEMÓ értékek. Üzleti döntéshez nem használható.
      </Notice>

      <section aria-labelledby="h-revenue" className="space-y-3">
        <div className="flex items-center gap-2"><h2 id="h-revenue" className="text-2xl">Árbevétel – {PERIOD_LABEL[key].toLowerCase()}</h2><DemoBadge label="TESZT" /></div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Stat label="Bruttó árbevétel" value={formatHuf(d.revenue.gross)} hint="fizetett és azt követő állapotú rendelések" />
          <Stat label="Nettó árbevétel" value={formatHuf(d.revenue.net)} hint="tételek − kedvezmény + szállítás" />
          <Stat label="Bruttó fedezet" value={d.margin.marginNet === null ? "n/a" : formatHuf(d.margin.marginNet)} hint={d.margin.marginNet === null ? "nincs bekerülési ár a tételeken" : `${pct(d.margin.marginPct)} · a tételérték ${pct(d.margin.coveragePct)}-ára számolva${d.margin.partial ? " (részleges)" : ""}`} tone={d.margin.marginNet === null ? "default" : "success"} />
          <Stat label="Fizetett rendelések" value={d.revenue.orders} hint={d.revenue.orders ? `átlagos kosár: ${formatHuf(Math.round(d.revenue.gross / d.revenue.orders))} bruttó` : undefined} />
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex items-start justify-between gap-2"><CardTitle>Rendelések állapot szerint</CardTitle>{link("orders:read", "/admin/rendelesek", "Rendelések")}</CardHeader>
          <CardBody><CountList rows={d.ordersByStatus.map((o) => ({ label: ORDER_STATUS_LABEL[o.status as OrderStatus] ?? o.status, count: o.count, extra: o.gross ? formatHuf(o.gross) : undefined }))} empty="Nincs rendelés az időszakban." /></CardBody>
        </Card>
        <Card>
          <CardHeader><div className="flex items-center gap-2"><CardTitle>Webshop-tölcsér</CardTitle><DemoBadge label="TESZT események" /></div><p className="mt-1 text-xs text-muted">Első feles eseménynapló, eseményszám ({PERIOD_LABEL[key].toLowerCase()}); a százalék az előző lépéshez mért arány.</p></CardHeader>
          <CardBody><Funnel steps={d.shopFunnel} caption="Webshop konverziós tölcsér" /></CardBody>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex items-start justify-between gap-2"><CardTitle>Alacsony készlet</CardTitle>{link("inventory:read", "/admin/keszlet?szint=alacsony", "Készlet")}</CardHeader>
          <CardBody>
            {d.lowStock.length === 0 ? <Notice kind="success">Minden változat az újrarendelési pont felett van.</Notice> : (
              <ul className="divide-y divide-line text-sm">
                {d.lowStock.map((l) => (
                  <li key={l.variantId} className="flex items-center justify-between gap-3 py-2">
                    <span className="min-w-0"><AlertTriangle className="mr-1.5 inline size-3.5 text-amber" aria-hidden />{hasPerm(user, "inventory:read") ? <Link href={`/admin/keszlet/${l.variantId}`} className="hover:text-oak-dark">{l.name}</Link> : l.name}<span className="block truncate text-xs text-muted tabular">{l.sku} · {l.productName}</span></span>
                    <span className="text-right text-xs whitespace-nowrap text-muted tabular"><strong className={cn("text-sm font-medium", l.available <= 0 ? "text-rust" : "text-amber")}>{l.available}</strong> szabad / pont: {l.reorderPoint}</span>
                  </li>
                ))}
              </ul>
            )}
          </CardBody>
        </Card>
        <Card>
          <CardHeader className="flex items-start justify-between gap-2"><CardTitle>Partnerek teljesítménye</CardTitle>{link("partners:read", "/admin/partnerek", "Partnerek")}</CardHeader>
          <CardBody>
            {d.partners.length === 0 ? <p className="text-sm text-muted">Nincs fizetett partneri rendelés az időszakban.</p> : (
              <Table className="border-0 bg-transparent [&_table]:min-w-0">
                <thead><tr><th scope="col">Partner</th><th scope="col" className="text-right">Rendelés</th><th scope="col" className="text-right">Nettó</th></tr></thead>
                <tbody>{d.partners.map((p) => <tr key={p.id}><td>{p.name}{p.isDemo && <span className="ml-2"><DemoBadge label="DEMÓ" /></span>}</td><td className="text-right tabular">{p.orders}</td><td className="text-right tabular whitespace-nowrap">{formatHuf(p.net)}</td></tr>)}</tbody>
              </Table>
            )}
          </CardBody>
        </Card>
      </div>

    </div>
  );
}
