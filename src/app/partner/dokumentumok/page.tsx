import { FileText } from "lucide-react";
import { EmptyState, PageHeader } from "@/components/ui/misc";
import { partnerDocuments } from "@/server/services/partner";
import { formatDate } from "@/lib/format";
import { partnerPageContext } from "../context";

export const metadata = { title: "Dokumentumok" };

export default async function PartnerDocumentsPage() {
  const ctx = await partnerPageContext();
  if (!ctx) return null;
  const docs = await partnerDocuments(ctx);
  return (
    <div className="space-y-6">
      <PageHeader eyebrow={ctx.companyName} title="Dokumentumok" description="Szerződések, árlisták és egyéb, a cégnek megosztott dokumentumok." />
      {docs.length === 0 ? <EmptyState title="Nincs megosztott dokumentum" /> : (
        <ul className="divide-y divide-line rounded-[var(--radius-lg)] border border-line bg-white/80">
          {docs.map((d) => (
            <li key={d.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
              <span className="flex items-start gap-3">
                <FileText className="mt-0.5 size-5 shrink-0 text-oak-dark" aria-hidden />
                <span><span className="font-medium">{d.title}</span><span className="block text-xs text-muted">{d.kind} · {formatDate(d.createdAt)}</span></span>
              </span>
              {d.upload ? <a className="link text-sm" href={`/api/uploads/${d.upload.id}`} target="_blank" rel="noreferrer">Megnyitás</a> : <span className="text-xs text-muted">Fájl feltöltésre vár</span>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
