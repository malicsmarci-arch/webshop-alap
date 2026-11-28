import type { Metadata } from "next";
import Link from "next/link";
import { hasPerm, requireStaff } from "@/server/auth/guards";
import { CONTENT_TYPE_LABEL, listContent } from "@/server/services/admin/content";
import { EmptyState, PageHeader, Table } from "@/components/ui/misc";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/form";
import { FilterBar, FilterItem, sp, type SearchParams } from "@/components/admin/kit/ui";
import { formatDate } from "@/lib/format";

export const metadata: Metadata = { title: "Tartalomkezelés" };

export default async function ContentListPage({ searchParams }: { searchParams: SearchParams }) {
  const user = await requireStaff("marketing:read");
  const qs = await searchParams;
  const f = { type: sp(qs, "tipus"), q: sp(qs, "q") };
  const rows = await listContent(f);
  const canWrite = hasPerm(user, "content:write");

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Marketing" title="Tartalomkezelés" description="Szakmai útmutatók, landing oldalak és statikus oldalak. Mentéskor automatikus ellenőrzés: igazolatlan egészségügyi/biztonsági állítás blokkol, vékony tartalom figyelmeztet." actions={canWrite && <ButtonLink href="/admin/tartalom/uj" size="sm">Új oldal</ButtonLink>} />
      <FilterBar resetHref="/admin/tartalom">
        <FilterItem label="Keresés (cím, slug)" htmlFor="q" className="sm:min-w-64"><Input id="q" name="q" defaultValue={f.q} className="h-9" /></FilterItem>
        <FilterItem label="Típus" htmlFor="tipus"><Select id="tipus" name="tipus" defaultValue={f.type ?? ""} className="h-9"><option value="">Mind</option>{Object.entries(CONTENT_TYPE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></FilterItem>
      </FilterBar>
      {rows.length === 0 ? <EmptyState title="Nincs tartalom" /> : (
        <Table>
          <caption className="sr-only">Tartalomoldalak</caption>
          <thead><tr><th scope="col">Cím</th><th scope="col">Típus</th><th scope="col">Állapot</th><th scope="col" className="text-right">Hossz</th><th scope="col">Ellenőrzés</th><th scope="col">Módosítva</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td><Link href={`/admin/tartalom/${r.id}`} className="font-medium text-ink hover:underline">{r.title}</Link><div className="text-xs text-muted"><code>{r.path}</code></div></td>
                <td>{CONTENT_TYPE_LABEL[r.type]}</td>
                <td><Badge tone={r.isPublished ? "success" : "neutral"}>{r.isPublished ? "Publikált" : "Piszkozat"}</Badge></td>
                <td className="text-right tabular">{r.bodyLength.toLocaleString("hu-HU")} kar.</td>
                <td>
                  <div className="flex flex-wrap gap-1">
                    {r.riskyClaims > 0 && <Badge tone="danger">Állítás-ellenőrzés: {r.riskyClaims}</Badge>}
                    {r.thin && <Badge tone="warning">Vékony tartalom</Badge>}
                    {r.seoIssueCount > 0 && <Badge tone="warning">SEO: {r.seoIssueCount}</Badge>}
                    {r.riskyClaims === 0 && !r.thin && r.seoIssueCount === 0 && <Badge tone="success">Rendben</Badge>}
                  </div>
                </td>
                <td className="whitespace-nowrap text-muted">{formatDate(r.updatedAt)}</td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
    </div>
  );
}
