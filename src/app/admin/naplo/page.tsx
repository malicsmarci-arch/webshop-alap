import type { Metadata } from "next";
import Link from "next/link";
import { requireStaff } from "@/server/auth/guards";
import { auditFilterOptions, listAudit } from "@/server/services/admin/system";
import { pageOf } from "@/server/services/admin/util";
import { jsonDiff } from "@/domain/audit/diff";
import { EmptyState, PageHeader, Table } from "@/components/ui/misc";
import { Badge } from "@/components/ui/badge";
import { Input, Select } from "@/components/ui/form";
import { FilterBar, FilterItem, Pagination, sp, type SearchParams } from "@/components/admin/kit/ui";
import { formatDate } from "@/lib/format";

export const metadata: Metadata = { title: "Auditnapló" };

export default async function AuditPage({ searchParams }: { searchParams: SearchParams }) {
  await requireStaff("audit:read");
  const qs = await searchParams;
  const f = { entityType: sp(qs, "entitas"), actorId: sp(qs, "szereplo"), action: sp(qs, "muvelet"), from: sp(qs, "tol"), to: sp(qs, "ig") };
  const [data, opts] = await Promise.all([listAudit({ ...f, page: pageOf(sp(qs, "oldal")) }), auditFilterOptions()]);

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Rendszer" title="Auditnapló" description="Minden admin-módosítás: ki, mikor, mit és milyen értékről milyenre változtatott. A napló nem szerkeszthető." />
      <FilterBar resetHref="/admin/naplo">
        <FilterItem label="Entitás" htmlFor="entitas"><Select id="entitas" name="entitas" defaultValue={f.entityType ?? ""} className="h-9"><option value="">Mind</option>{opts.entityTypes.map((t) => <option key={t.value} value={t.value}>{t.value} ({t.count})</option>)}</Select></FilterItem>
        <FilterItem label="Szereplő" htmlFor="szereplo"><Select id="szereplo" name="szereplo" defaultValue={f.actorId ?? ""} className="h-9"><option value="">Mind</option>{opts.actors.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</Select></FilterItem>
        <FilterItem label="Művelet (előtag)" htmlFor="muvelet"><Input id="muvelet" name="muvelet" defaultValue={f.action} placeholder="pl. order." className="h-9" /></FilterItem>
        <FilterItem label="Ettől" htmlFor="tol"><Input id="tol" name="tol" type="date" defaultValue={f.from} className="h-9" /></FilterItem>
        <FilterItem label="Eddig" htmlFor="ig"><Input id="ig" name="ig" type="date" defaultValue={f.to} className="h-9" /></FilterItem>
      </FilterBar>
      {data.rows.length === 0 ? <EmptyState title="Nincs bejegyzés" /> : (
        <>
          <Table>
            <caption className="sr-only">Auditnapló bejegyzések</caption>
            <thead><tr><th scope="col">Időpont</th><th scope="col">Szereplő</th><th scope="col">Művelet</th><th scope="col">Entitás</th><th scope="col">Változás</th></tr></thead>
            <tbody>
              {data.rows.map((e) => {
                const diff = jsonDiff(e.before, e.after);
                return (
                  <tr key={e.id} className="align-top">
                    <td className="whitespace-nowrap"><Link className="link" href={`/admin/naplo/${e.id}`}>{formatDate(e.createdAt, true)}</Link></td>
                    <td>{e.actor?.name ?? <span className="text-muted">rendszer</span>}</td>
                    <td><code className="text-xs">{e.action}</code></td>
                    <td className="text-xs"><Badge>{e.entityType}</Badge>{e.entityId && <div className="mt-1 max-w-40 truncate text-muted" title={e.entityId}>{e.entityId}</div>}</td>
                    <td className="text-xs text-muted">{diff.length === 0 ? "–" : `${diff.length} mező: ${diff.slice(0, 3).map((d) => d.path).join(", ")}${diff.length > 3 ? "…" : ""}`}</td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
          <Pagination page={data.page} pages={data.pages} total={data.total} basePath="/admin/naplo" params={{ entitas: f.entityType, szereplo: f.actorId, muvelet: f.action, tol: f.from, ig: f.to }} />
        </>
      )}
    </div>
  );
}
