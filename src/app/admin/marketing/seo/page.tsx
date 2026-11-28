import type { Metadata } from "next";
import Link from "next/link";
import { hasPerm, requireStaff } from "@/server/auth/guards";
import { seoReport } from "@/server/services/admin/marketing";
import { SEO_LIMITS, charLength } from "@/domain/marketing/seo";
import { PageHeader, Stat, Table } from "@/components/ui/misc";
import { Badge } from "@/components/ui/badge";
import { Checkbox, Input, Select } from "@/components/ui/form";
import { Notice } from "@/components/ui/notice";
import { ActionForm, FormField, SubmitButton } from "@/components/admin/kit/action-form";
import { Section, sp, type SearchParams } from "@/components/admin/kit/ui";
import { MarketingNav } from "@/components/admin/marketing/coupon-fields";
import { deleteSeoOverrideAction, seoOverrideAction } from "../actions";

export const metadata: Metadata = { title: "Marketing – SEO-állapot" };

const KIND_LABEL = { product: "Termék", category: "Kategória", content: "Tartalom" } as const;

export default async function SeoPage({ searchParams }: { searchParams: SearchParams }) {
  const user = await requireStaff("marketing:read");
  const qs = await searchParams;
  const kind = sp(qs, "tipus");
  const onlyIssues = sp(qs, "hibas") === "1";
  const prefillPath = sp(qs, "utvonal");
  const { rows, summary, overrides } = await seoReport();
  const canWrite = hasPerm(user, "marketing:write");
  const shown = rows.filter((r) => (!kind || r.subject.kind === kind) && (!onlyIssues || r.issues.length > 0));

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Marketing" title="SEO-állapot" description={`Minden aktív termék, aktív kategória és publikált tartalomoldal ellenőrzése: SEO cím (max. ${SEO_LIMITS.titleMax} karakter), meta leírás (${SEO_LIMITS.descriptionMin}–${SEO_LIMITS.descriptionMax} karakter), képek alt szövege.`} />
      <MarketingNav current="seo" />
      <Notice kind="info">Amíg a <code>PUBLIC_INDEXING</code> nincs bekapcsolva, minden oldal noindex – a riport az indulás előkészítését szolgálja.</Notice>

      <div className="grid gap-3 sm:grid-cols-4">
        <Stat label="Ellenőrzött oldal" value={summary.total} />
        <Stat label="Rendben" value={summary.ok} tone="success" />
        <Stat label="Hibás (kötelező mező)" value={summary.withErrors} tone={summary.withErrors ? "warning" : "default"} />
        <Stat label="Összes jelzés" value={summary.issueCount} />
      </div>

      <form method="get" className="flex flex-wrap items-end gap-3" aria-label="SEO riport szűrése">
        <div className="space-y-1"><label htmlFor="tipus" className="block text-xs font-medium text-muted">Típus</label>
          <Select id="tipus" name="tipus" defaultValue={kind ?? ""} className="h-9 w-44"><option value="">Mind</option><option value="product">Termék</option><option value="category">Kategória</option><option value="content">Tartalom</option></Select>
        </div>
        <Checkbox name="hibas" value="1" defaultChecked={onlyIssues} label="Csak a jelzéssel rendelkezők" className="mb-2" />
        <button type="submit" className="h-9 rounded-full border border-ink/20 px-4 text-sm hover:border-ink">Szűrés</button>
      </form>

      <Table>
        <caption className="sr-only">SEO-ellenőrzés eredménye</caption>
        <thead><tr><th scope="col">Oldal</th><th scope="col">Tényleges cím / leírás</th><th scope="col">Jelzések</th><th scope="col"><span className="sr-only">Művelet</span></th></tr></thead>
        <tbody>
          {shown.map((r) => (
            <tr key={`${r.subject.kind}-${r.subject.id}`}>
              <td className="align-top">
                <div className="font-medium text-ink">{r.subject.label}</div>
                <div className="text-xs text-muted">{KIND_LABEL[r.subject.kind]} · <code>{r.subject.path}</code></div>
                <div className="mt-1 flex gap-1">{r.overridden && <Badge tone="info">felülírva</Badge>}{r.noindex && <Badge tone="dark">noindex</Badge>}</div>
              </td>
              <td className="max-w-md align-top text-xs">
                <p className="text-ink">{r.effectiveTitle ?? <span className="text-rust">– nincs cím –</span>}{r.effectiveTitle && <span className="ml-1 text-muted">({charLength(r.effectiveTitle)})</span>}</p>
                <p className="mt-1 text-muted">{r.effectiveDescription ?? <span className="text-rust">– nincs leírás –</span>}{r.effectiveDescription && <span className="ml-1">({charLength(r.effectiveDescription)})</span>}</p>
              </td>
              <td className="align-top">
                {r.issues.length === 0 ? <Badge tone="success">Rendben</Badge> : (
                  <ul className="space-y-1">{r.issues.map((i) => <li key={i.code} className="flex items-start gap-1.5 text-xs"><Badge tone={i.severity === "error" ? "danger" : "warning"}>{i.severity === "error" ? "Hiba" : "Figyelem"}</Badge><span>{i.message}</span></li>)}</ul>
                )}
              </td>
              <td className="align-top whitespace-nowrap text-xs">
                {r.subject.kind === "content" && <Link className="link" href={`/admin/tartalom/${r.subject.id}`}>Szerkesztés</Link>}
                {r.subject.kind !== "content" && canWrite && <Link className="link" href={`/admin/marketing/seo?utvonal=${encodeURIComponent(r.subject.path)}#felulirasok`}>Felülírás</Link>}
              </td>
            </tr>
          ))}
        </tbody>
      </Table>
      <p className="text-xs text-muted">Termék- és kategória-SEO mezők a termékkezelőben szerkeszthetők; itt útvonal szerinti felülírás adható.</p>

      <div id="felulirasok">
        <Section title="SEO-felülírások (útvonal szerint)" description="Elsőbbséget élvez az oldal saját SEO-mezőivel szemben. Kanonikus URL: relatív (/…) vagy teljes https:// cím.">
          {overrides.length > 0 && (
            <ul className="mb-6 space-y-4">
              {overrides.map((o) => (
                <li key={o.id} className="rounded-[var(--radius-md)] border border-line p-4">
                  {canWrite ? (
                    <>
                      <ActionForm action={seoOverrideAction} className="grid gap-3 md:grid-cols-2">
                        <input type="hidden" name="id" value={o.id} />
                        <OverrideFields prefix={o.id} values={o} />
                        <div className="flex gap-2 md:col-span-2"><SubmitButton size="sm">Mentés</SubmitButton></div>
                      </ActionForm>
                      <ActionForm action={deleteSeoOverrideAction} className="mt-2" confirm={`Törli a(z) ${o.path} felülírását?`}>
                        <input type="hidden" name="id" value={o.id} />
                        <SubmitButton size="sm" variant="ghost" pendingLabel="Törlés…">Felülírás törlése</SubmitButton>
                      </ActionForm>
                    </>
                  ) : (
                    <p className="text-sm"><code>{o.path}</code> · {o.title ?? "–"} {o.noindex && <Badge tone="dark">noindex</Badge>}</p>
                  )}
                </li>
              ))}
            </ul>
          )}
          {canWrite && (
            <ActionForm action={seoOverrideAction} className="grid gap-3 md:grid-cols-2" resetOnSuccess aria-label="Új felülírás">
              <p className="text-sm font-medium text-graphite md:col-span-2">Új felülírás</p>
              <OverrideFields prefix="new" values={{ path: prefillPath ?? "", title: null, description: null, noindex: false, canonical: null }} />
              <div className="md:col-span-2"><SubmitButton>Felülírás hozzáadása</SubmitButton></div>
            </ActionForm>
          )}
        </Section>
      </div>
    </div>
  );
}

function OverrideFields({ prefix, values }: { prefix: string; values: { path: string; title: string | null; description: string | null; noindex: boolean; canonical: string | null } }) {
  const id = (n: string) => `${n}-${prefix}`;
  return (
    <>
      <FormField label="Útvonal" name="path" htmlFor={id("path")} required><Input id={id("path")} name="path" defaultValue={values.path} placeholder="/termekek/kategoria" /></FormField>
      <FormField label="Kanonikus URL" name="canonical" htmlFor={id("canonical")}><Input id={id("canonical")} name="canonical" defaultValue={values.canonical ?? ""} /></FormField>
      <FormField label={`SEO cím (max. ${SEO_LIMITS.titleMax})`} name="title" htmlFor={id("title")}><Input id={id("title")} name="title" defaultValue={values.title ?? ""} maxLength={120} /></FormField>
      <FormField label={`Meta leírás (${SEO_LIMITS.descriptionMin}–${SEO_LIMITS.descriptionMax})`} name="description" htmlFor={id("description")}><Input id={id("description")} name="description" defaultValue={values.description ?? ""} maxLength={320} /></FormField>
      <Checkbox name="noindex" defaultChecked={values.noindex} label="noindex (ne indexelje a kereső)" />
    </>
  );
}
