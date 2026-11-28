import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireStaff } from "@/server/auth/guards";
import { NotFoundError } from "@/server/errors";
import { getOutboundEmail } from "@/server/services/admin/system";
import { Breadcrumbs, PageHeader } from "@/components/ui/misc";
import { Notice } from "@/components/ui/notice";
import { KeyValues, Section } from "@/components/admin/kit/ui";
import { formatDate } from "@/lib/format";

export const metadata: Metadata = { title: "Demó e-mail" };

const RELATED: Record<string, string> = { order: "/admin/rendelesek/", partner: "/admin/partnerek/", return: "/admin/visszaru/" };

export default async function OutboxMessagePage({ params }: { params: Promise<{ id: string }> }) {
  await requireStaff("outbox:read");
  const { id } = await params;
  const m = await getOutboundEmail(id).catch((e) => {
    if (e instanceof NotFoundError) notFound();
    throw e;
  });
  const relatedHref = m.relatedType && m.relatedId && RELATED[m.relatedType] ? `${RELATED[m.relatedType]}${m.relatedId}` : null;

  return (
    <div className="space-y-6">
      <Breadcrumbs items={[{ label: "Demó postafiók", href: "/admin/postafiok" }, { label: m.subject }]} />
      <PageHeader eyebrow="Demó postafiók" title={m.subject} />
      <Notice kind="demo" title="Demó postafiók – semmi nem került kiküldésre">Ez az üzenet csak az adatbázisban létezik ({m.provider}).</Notice>
      <Section title="Fejléc">
        <KeyValues cols={3} items={[["Címzett", m.to], ["Rögzítve", formatDate(m.createdAt, true)], ["Sablon", m.template], ["Szolgáltató", m.provider], ["Állapot", m.status === "captured" ? "rögzítve, nem küldve" : m.status], ["Kapcsolódó", relatedHref ? <Link key="r" className="link" href={relatedHref}>{m.relatedType}</Link> : (m.relatedType ?? "–")]]} />
      </Section>
      <Section title="Megjelenítés" description="Biztonsági okból elszigetelt keretben (szkriptek, űrlapok és linkek letiltva).">
        <iframe title={`E-mail előnézet: ${m.subject}`} srcDoc={m.html} sandbox="" referrerPolicy="no-referrer" className="h-[640px] w-full rounded-[var(--radius-md)] border border-line bg-white" />
      </Section>
      {m.text && (
        <Section title="Szöveges változat">
          <pre className="overflow-auto rounded-[var(--radius-md)] bg-paper-2 p-3 text-sm whitespace-pre-wrap">{m.text}</pre>
        </Section>
      )}
    </div>
  );
}
