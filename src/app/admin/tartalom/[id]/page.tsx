import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { hasPerm, requireStaff } from "@/server/auth/guards";
import { NotFoundError } from "@/server/errors";
import { checkContent, CONTENT_TYPE_LABEL, getContent } from "@/server/services/admin/content";
import { contentPath, seoIssues } from "@/domain/marketing/seo";
import { Breadcrumbs, PageHeader } from "@/components/ui/misc";
import { Badge } from "@/components/ui/badge";
import { Notice } from "@/components/ui/notice";
import { ActionForm, SubmitButton } from "@/components/admin/kit/action-form";
import { sp, type SearchParams } from "@/components/admin/kit/ui";
import { ContentFields } from "@/components/admin/tartalom/content-fields";
import { formatDate } from "@/lib/format";
import { deleteContentAction, publishContentAction, updateContentAction } from "../actions";

export const metadata: Metadata = { title: "Tartalomoldal" };

export default async function ContentEditPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: SearchParams }) {
  const user = await requireStaff("marketing:read");
  const { id } = await params;
  const qs = await searchParams;
  const page = await getContent(id).catch((e) => {
    if (e instanceof NotFoundError) notFound();
    throw e;
  });
  const canWrite = hasPerm(user, "content:write");
  const canOverride = hasPerm(user, "claims:verify");
  const check = checkContent(page);
  const seo = seoIssues({ kind: "content", id: page.id, label: page.title, path: "", seoTitle: page.seoTitle, seoDescription: page.seoDescription });
  const path = contentPath(page.type, page.slug);

  return (
    <div className="space-y-6">
      <Breadcrumbs items={[{ label: "Tartalomkezelés", href: "/admin/tartalom" }, { label: page.title }]} />
      <PageHeader
        eyebrow={CONTENT_TYPE_LABEL[page.type]}
        title={page.title}
        description={<span className="flex flex-wrap items-center gap-2"><Badge tone={page.isPublished ? "success" : "neutral"}>{page.isPublished ? `Publikálva ${formatDate(page.publishedAt)}` : "Piszkozat"}</Badge><code className="text-sm">{path}</code>{page.isPublished && <a className="link text-sm" href={path} target="_blank" rel="noopener">Megnyitás</a>}</span>}
        actions={canWrite && (
          <ActionForm action={publishContentAction} confirm={page.isPublished ? "Visszavonja a publikálást?" : "Publikálja az oldalt?"}>
            <input type="hidden" name="id" value={page.id} />
            <input type="hidden" name="publish" value={page.isPublished ? "0" : "1"} />
            <SubmitButton size="sm" variant={page.isPublished ? "outline" : "primary"} pendingLabel="…">{page.isPublished ? "Publikálás visszavonása" : "Publikálás"}</SubmitButton>
          </ActionForm>
        )}
      />

      {sp(qs, "letrehozva") && <Notice kind="success">Az oldal létrejött.</Notice>}
      {check.risky.length > 0 && <Notice kind="error" title="Igazolatlan állítás a szövegben">{check.risky.join("; ")}. Módosítás nélkül csak szakmai magyarázó szövegként, „claims:verify” jogosultsággal menthető.</Notice>}
      {check.warnings.map((w) => <Notice key={w} kind="warning">{w}</Notice>)}
      {seo.length > 0 && <Notice kind="warning" title="SEO">{seo.map((i) => i.message).join(" ")}</Notice>}

      {canWrite ? (
        <ActionForm action={updateContentAction} className="space-y-4">
          <input type="hidden" name="id" value={page.id} />
          <ContentFields page={page} canOverrideClaims={canOverride} />
          <SubmitButton pendingLabel="Mentés…">Mentés</SubmitButton>
        </ActionForm>
      ) : (
        <Notice kind="info">Szerkesztéshez „content:write” jogosultság szükséges.</Notice>
      )}

      {canWrite && !page.isPublished && (
        <ActionForm action={deleteContentAction} confirm="Véglegesen törli az oldalt?">
          <input type="hidden" name="id" value={page.id} />
          <SubmitButton size="sm" variant="danger" pendingLabel="Törlés…">Oldal törlése</SubmitButton>
        </ActionForm>
      )}
    </div>
  );
}
