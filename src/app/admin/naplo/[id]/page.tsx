import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireStaff } from "@/server/auth/guards";
import { NotFoundError } from "@/server/errors";
import { getAuditEntry } from "@/server/services/admin/system";
import { formatDiffValue, jsonDiff, type DiffKind } from "@/domain/audit/diff";
import { Breadcrumbs, PageHeader, Table } from "@/components/ui/misc";
import { Badge, type Tone } from "@/components/ui/badge";
import { JsonBlock, KeyValues, Section } from "@/components/admin/kit/ui";
import { formatDate } from "@/lib/format";

export const metadata: Metadata = { title: "Auditnapló bejegyzés" };

const KIND: Record<DiffKind, { label: string; tone: Tone }> = { added: { label: "Új", tone: "success" }, removed: { label: "Törölve", tone: "danger" }, changed: { label: "Módosult", tone: "warning" }, same: { label: "Változatlan", tone: "neutral" } };

export default async function AuditEntryPage({ params }: { params: Promise<{ id: string }> }) {
  await requireStaff("audit:read");
  const { id } = await params;
  const e = await getAuditEntry(id).catch((err) => {
    if (err instanceof NotFoundError) notFound();
    throw err;
  });
  const diff = jsonDiff(e.before, e.after);

  return (
    <div className="space-y-6">
      <Breadcrumbs items={[{ label: "Auditnapló", href: "/admin/naplo" }, { label: e.action }]} />
      <PageHeader eyebrow="Auditnapló" title={e.action} description={formatDate(e.createdAt, true)} />
      <Section title="Bejegyzés">
        <KeyValues cols={3} items={[["Szereplő", e.actor ? `${e.actor.name} (${e.actor.email})` : "rendszer"], ["Entitás", e.entityType], ["Azonosító", e.entityId ?? "–"], ["IP", e.ip ?? "–"]]} />
      </Section>
      <Section title="Változások (előtte → utána)">
        {diff.length === 0 ? <p className="text-sm text-muted">Nincs összehasonlítható mező.</p> : (
          <Table>
            <thead><tr><th scope="col">Mező</th><th scope="col">Változás</th><th scope="col">Előtte</th><th scope="col">Utána</th></tr></thead>
            <tbody>
              {diff.map((d) => (
                <tr key={d.path} className="align-top">
                  <td><code className="text-xs">{d.path}</code></td>
                  <td><Badge tone={KIND[d.kind].tone}>{KIND[d.kind].label}</Badge></td>
                  <td className="max-w-xs text-xs break-words text-rust"><span className="sr-only">Előtte: </span>{d.kind === "added" ? "–" : <del className="decoration-rust/40">{formatDiffValue(d.before)}</del>}</td>
                  <td className="max-w-xs text-xs break-words text-moss"><span className="sr-only">Utána: </span>{d.kind === "removed" ? "–" : <ins className="no-underline">{formatDiffValue(d.after)}</ins>}</td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Section>
      <div className="grid gap-6 lg:grid-cols-2">
        <Section title="Előtte (nyers JSON)"><JsonBlock value={e.before} /></Section>
        <Section title="Utána (nyers JSON)"><JsonBlock value={e.after} /></Section>
      </div>
    </div>
  );
}
