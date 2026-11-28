import type { Metadata } from "next";
import Link from "next/link";
import { requireStaff } from "@/server/auth/guards";
import { listOrders } from "@/server/services/admin/orders";
import { pageOf } from "@/server/services/admin/util";
import { ORDER_STATUS_LABEL, ORDER_TRANSITIONS, type OrderStatus } from "@/domain/orders/status";
import { PageHeader, Table, EmptyState } from "@/components/ui/misc";
import { Badge, DemoBadge } from "@/components/ui/badge";
import { Input, Select } from "@/components/ui/form";
import { FilterBar, FilterItem, Pagination, sp, type SearchParams } from "@/components/admin/kit/ui";
import { OrderStatusBadge } from "@/components/admin/rendelesek/labels";
import { formatDate, formatHuf } from "@/lib/format";

export const metadata: Metadata = { title: "Rendelések" };

export default async function OrdersPage({ searchParams }: { searchParams: SearchParams }) {
  await requireStaff("orders:read");
  const params = await searchParams;
  const f = { status: sp(params, "allapot"), type: sp(params, "tipus"), q: sp(params, "q"), from: sp(params, "tol"), to: sp(params, "ig") };
  const data = await listOrders({ ...f, page: pageOf(sp(params, "oldal")) });
  const statuses = Object.keys(ORDER_TRANSITIONS) as OrderStatus[];
  const urgent = (data.byStatus.AWAITING_SHIPPING_QUOTE ?? 0) + (data.byStatus.PAID ?? 0);

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Kereskedelem" title="Rendelések" description={<>Webshop- és partneri rendelések. Fejlesztői környezetben minden rendelés <strong>TESZT</strong>.{urgent > 0 && <> Teendő: {urgent} rendelés (fuvardíjra vár / fizetve, indítható).</>}</>} />

      <div className="flex flex-wrap gap-2" aria-label="Állapot szerinti gyorsszűrők">
        {statuses.filter((s) => data.byStatus[s]).map((s) => (
          <Link key={s} href={`/admin/rendelesek?allapot=${s}`} className="rounded-full border border-line bg-white/70 px-3 py-1 text-xs text-graphite hover:border-ink" aria-current={f.status === s ? "true" : undefined}>
            {ORDER_STATUS_LABEL[s]} <span className="tabular text-muted">({data.byStatus[s]})</span>
          </Link>
        ))}
      </div>

      <FilterBar resetHref="/admin/rendelesek">
        <FilterItem label="Keresés (szám, e-mail, név)" htmlFor="q" className="sm:min-w-64">
          <Input id="q" name="q" defaultValue={f.q} placeholder="VRL-2026-… vagy e-mail" className="h-9" />
        </FilterItem>
        <FilterItem label="Állapot" htmlFor="allapot">
          <Select id="allapot" name="allapot" defaultValue={f.status ?? ""} className="h-9">
            <option value="">Mind</option>
            {statuses.map((s) => <option key={s} value={s}>{ORDER_STATUS_LABEL[s]}</option>)}
          </Select>
        </FilterItem>
        <FilterItem label="Vevőtípus" htmlFor="tipus">
          <Select id="tipus" name="tipus" defaultValue={f.type ?? ""} className="h-9">
            <option value="">Mind</option>
            <option value="B2C">Lakossági (B2C)</option>
            <option value="B2B">Partner (B2B)</option>
          </Select>
        </FilterItem>
        <FilterItem label="Leadva ettől" htmlFor="tol"><Input id="tol" name="tol" type="date" defaultValue={f.from} className="h-9" /></FilterItem>
        <FilterItem label="Leadva eddig" htmlFor="ig"><Input id="ig" name="ig" type="date" defaultValue={f.to} className="h-9" /></FilterItem>
      </FilterBar>

      {data.rows.length === 0 ? (
        <EmptyState title="Nincs találat" description="Módosítsa a szűrőket." />
      ) : (
        <>
          <Table>
            <caption className="sr-only">Rendelések listája</caption>
            <thead>
              <tr><th scope="col">Szám</th><th scope="col">Ügyfél</th><th scope="col">Típus</th><th scope="col">Állapot</th><th scope="col" className="text-right">Bruttó</th><th scope="col">Leadva</th></tr>
            </thead>
            <tbody>
              {data.rows.map((o) => (
                <tr key={o.id}>
                  <td className="whitespace-nowrap">
                    <Link href={`/admin/rendelesek/${o.id}`} className="font-medium text-ink hover:underline">{o.number}</Link>
                    <div className="mt-0.5 flex gap-1">{o.isTest && <Badge tone="demo">TESZT</Badge>}{o.isDemo && <DemoBadge label="DEMÓ" />}</div>
                  </td>
                  <td>
                    <div className="text-ink">{o.businessAccount?.companyName ?? o.customerName}</div>
                    <div className="text-xs text-muted">{o.email}</div>
                  </td>
                  <td><Badge tone={o.customerType === "B2B" ? "dark" : "neutral"}>{o.customerType}</Badge></td>
                  <td><OrderStatusBadge status={o.status} /></td>
                  <td className="text-right tabular whitespace-nowrap">{o.totalGross === null ? <span className="text-amber">fuvardíjra vár</span> : formatHuf(o.totalGross)}</td>
                  <td className="whitespace-nowrap text-muted">{formatDate(o.placedAt, true)}</td>
                </tr>
              ))}
            </tbody>
          </Table>
          <Pagination page={data.page} pages={data.pages} total={data.total} basePath="/admin/rendelesek" params={{ allapot: f.status, tipus: f.type, q: f.q, tol: f.from, ig: f.to }} />
        </>
      )}
    </div>
  );
}
