import type { Metadata } from "next";
import Link from "next/link";
import { requireStaff } from "@/server/auth/guards";
import { listOutbox } from "@/server/services/admin/system";
import { pageOf } from "@/server/services/admin/util";
import { EmptyState, PageHeader, Table } from "@/components/ui/misc";
import { Badge } from "@/components/ui/badge";
import { Input, Select } from "@/components/ui/form";
import { Notice } from "@/components/ui/notice";
import { FilterBar, FilterItem, Pagination, sp, type SearchParams } from "@/components/admin/kit/ui";
import { formatDate } from "@/lib/format";

export const metadata: Metadata = { title: "Demó postafiók" };

export default async function OutboxPage({ searchParams }: { searchParams: SearchParams }) {
  await requireStaff("outbox:read");
  const qs = await searchParams;
  const f = { q: sp(qs, "q"), template: sp(qs, "sablon") };
  const data = await listOutbox({ ...f, page: pageOf(sp(qs, "oldal")) });

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Rendszer" title="Demó postafiók" description="A rendszer által „küldött” e-mailek fejlesztői rögzítése." />
      <Notice kind="demo" title="Demó postafiók – semmi nem került kiküldésre">A dev-outbox szolgáltató minden levelet csak ide ment; valós címzetthez automatikus e-mail nem megy ki.</Notice>
      <FilterBar resetHref="/admin/postafiok">
        <FilterItem label="Keresés (címzett, tárgy)" htmlFor="q" className="sm:min-w-64"><Input id="q" name="q" defaultValue={f.q} className="h-9" /></FilterItem>
        <FilterItem label="Sablon" htmlFor="sablon"><Select id="sablon" name="sablon" defaultValue={f.template ?? ""} className="h-9"><option value="">Mind</option>{data.templates.map((t) => <option key={t.value} value={t.value}>{t.value} ({t.count})</option>)}</Select></FilterItem>
      </FilterBar>
      {data.rows.length === 0 ? <EmptyState title="Nincs rögzített üzenet" /> : (
        <>
          <Table>
            <caption className="sr-only">Rögzített e-mailek</caption>
            <thead><tr><th scope="col">Időpont</th><th scope="col">Címzett</th><th scope="col">Tárgy</th><th scope="col">Sablon</th><th scope="col">Állapot</th></tr></thead>
            <tbody>
              {data.rows.map((m) => (
                <tr key={m.id}>
                  <td className="whitespace-nowrap text-muted">{formatDate(m.createdAt, true)}</td>
                  <td className="text-xs">{m.to}</td>
                  <td><Link className="font-medium text-ink hover:underline" href={`/admin/postafiok/${m.id}`}>{m.subject}</Link></td>
                  <td><code className="text-xs">{m.template}</code></td>
                  <td><Badge tone={m.status === "captured" ? "demo" : m.status === "failed" ? "danger" : "info"}>{m.status === "captured" ? "rögzítve, nem küldve" : m.status}</Badge></td>
                </tr>
              ))}
            </tbody>
          </Table>
          <Pagination page={data.page} pages={data.pages} total={data.total} basePath="/admin/postafiok" params={{ q: f.q, sablon: f.template }} />
        </>
      )}
    </div>
  );
}
