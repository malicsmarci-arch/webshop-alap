import type { Metadata } from "next";
import Link from "next/link";
import { requireStaff } from "@/server/auth/guards";
import { listPartners } from "@/server/services/admin/partners";
import { PARTNER_STATUS_LABEL, PARTNER_TYPE_LABEL, type PartnerStatus } from "@/domain/partners/status";
import { EmptyState, PageHeader, Table } from "@/components/ui/misc";
import { DemoBadge } from "@/components/ui/badge";
import { Input, Select } from "@/components/ui/form";
import { Notice } from "@/components/ui/notice";
import { FilterBar, FilterItem, sp, type SearchParams } from "@/components/admin/kit/ui";
import { PartnerStatusBadge } from "@/components/admin/partnerek/labels";
import { formatDate } from "@/lib/format";

export const metadata: Metadata = { title: "B2B partnerek" };

export default async function PartnersPage({ searchParams }: { searchParams: SearchParams }) {
  await requireStaff("partners:read");
  const params = await searchParams;
  const f = { status: sp(params, "allapot"), q: sp(params, "q") };
  const { rows, counts } = await listPartners(f);
  const pending = counts.PENDING ?? 0;

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Kereskedelem" title="B2B partnerek" description="Asztalosok, belsőépítészek, kivitelezők és viszonteladók. Partneri árat és halasztott fizetést csak jóváhagyott fiók kap." />
      {pending > 0 && <Notice kind="warning" title={`${pending} partner jóváhagyásra vár`}><Link href="/admin/partnerek?allapot=PENDING">Függő regisztrációk megtekintése</Link></Notice>}
      <FilterBar resetHref="/admin/partnerek">
        <FilterItem label="Keresés (cégnév, adószám)" htmlFor="q" className="sm:min-w-64"><Input id="q" name="q" defaultValue={f.q} className="h-9" /></FilterItem>
        <FilterItem label="Állapot" htmlFor="allapot">
          <Select id="allapot" name="allapot" defaultValue={f.status ?? ""} className="h-9"><option value="">Mind</option>{(Object.keys(PARTNER_STATUS_LABEL) as PartnerStatus[]).map((s) => <option key={s} value={s}>{PARTNER_STATUS_LABEL[s]} ({counts[s] ?? 0})</option>)}</Select>
        </FilterItem>
      </FilterBar>
      {rows.length === 0 ? <EmptyState title="Nincs partner" /> : (
        <Table>
          <caption className="sr-only">B2B partnerek</caption>
          <thead><tr><th scope="col">Cég</th><th scope="col">Típus</th><th scope="col">Állapot</th><th scope="col">Árlista</th><th scope="col" className="text-right">Fizetési határidő</th><th scope="col" className="text-right">Ügyintéző / rendelés</th><th scope="col">Regisztrált</th></tr></thead>
          <tbody>
            {rows.map((p) => (
              <tr key={p.id}>
                <td><Link href={`/admin/partnerek/${p.id}`} className="font-medium text-ink hover:underline">{p.companyName}</Link><div className="flex items-center gap-1 text-xs text-muted">{p.taxNumber}{p.isDemo && <DemoBadge label="DEMÓ" />}</div></td>
                <td>{PARTNER_TYPE_LABEL[p.type] ?? p.type}</td>
                <td><PartnerStatusBadge status={p.status} /></td>
                <td>{p.priceList?.name ?? <span className="text-muted">listaár</span>}</td>
                <td className="text-right tabular">{p.paymentTermsDays > 0 ? `${p.paymentTermsDays} nap` : "előre fizetés"}</td>
                <td className="text-right tabular">{p._count.members} / {p._count.orders}</td>
                <td className="whitespace-nowrap text-muted">{formatDate(p.createdAt)}</td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
    </div>
  );
}
