/**
 * SEO-ellenőrző – tiszta függvények (nincs I/O).
 *
 * Minden AKTÍV termékre, aktív kategóriára és publikált tartalomoldalra lefut az
 * admin SEO-állapot oldalán. Az SeoOverride (útvonal szerinti felülírás) a
 * tényleges címet / leírást adja, ha ki van töltve.
 */

export const SEO_LIMITS = { titleMax: 60, descriptionMin: 70, descriptionMax: 160 } as const;

export type SeoSubjectKind = "product" | "category" | "content";

export interface SeoSubject {
  kind: SeoSubjectKind;
  id: string;
  label: string;
  path: string;
  seoTitle?: string | null;
  seoDescription?: string | null;
  /** csak termékeknél: a képek alt szövegei (null = nem értelmezett) */
  images?: Array<{ alt: string | null | undefined }> | null;
}

export interface SeoOverrideInput {
  path: string;
  title?: string | null;
  description?: string | null;
  noindex?: boolean;
}

export type SeoIssueCode =
  | "missing_title"
  | "title_too_long"
  | "missing_description"
  | "description_too_short"
  | "description_too_long"
  | "missing_images"
  | "missing_image_alt";

export type SeoSeverity = "error" | "warning";

export interface SeoIssue {
  code: SeoIssueCode;
  severity: SeoSeverity;
  message: string;
}

export interface SeoAuditRow {
  subject: SeoSubject;
  effectiveTitle: string | null;
  effectiveDescription: string | null;
  overridden: boolean;
  noindex: boolean;
  issues: SeoIssue[];
}

const clean = (s: string | null | undefined) => {
  const t = (s ?? "").replace(/\s+/g, " ").trim();
  return t.length ? t : null;
};

/** Karakterszám (Unicode kódpontok, nem UTF-16 egységek – az „ő/ű” is 1 karakter). */
export function charLength(s: string): number {
  return [...s].length;
}

export function seoIssues(subject: SeoSubject, override?: SeoOverrideInput | null): SeoIssue[] {
  const title = clean(override?.title) ?? clean(subject.seoTitle);
  const description = clean(override?.description) ?? clean(subject.seoDescription);
  const issues: SeoIssue[] = [];

  if (!title) issues.push({ code: "missing_title", severity: "error", message: "Hiányzó SEO cím." });
  else if (charLength(title) > SEO_LIMITS.titleMax)
    issues.push({ code: "title_too_long", severity: "warning", message: `Túl hosszú SEO cím (${charLength(title)} > ${SEO_LIMITS.titleMax} karakter).` });

  if (!description) issues.push({ code: "missing_description", severity: "error", message: "Hiányzó meta leírás." });
  else {
    const n = charLength(description);
    if (n < SEO_LIMITS.descriptionMin)
      issues.push({ code: "description_too_short", severity: "warning", message: `Rövid meta leírás (${n} < ${SEO_LIMITS.descriptionMin} karakter).` });
    else if (n > SEO_LIMITS.descriptionMax)
      issues.push({ code: "description_too_long", severity: "warning", message: `Hosszú meta leírás (${n} > ${SEO_LIMITS.descriptionMax} karakter).` });
  }

  if (subject.kind === "product" && subject.images) {
    if (subject.images.length === 0) issues.push({ code: "missing_images", severity: "warning", message: "A terméknek nincs képe." });
    const noAlt = subject.images.filter((i) => !clean(i.alt)).length;
    if (noAlt > 0) issues.push({ code: "missing_image_alt", severity: "error", message: `${noAlt} kép alt szöveg nélkül.` });
  }
  return issues;
}

/** Teljes riport: útvonal szerinti felülírással, a hibás tételek előre rendezve. */
export function auditSeo(subjects: SeoSubject[], overrides: SeoOverrideInput[] = []): SeoAuditRow[] {
  const byPath = new Map(overrides.map((o) => [o.path, o]));
  const rows = subjects.map<SeoAuditRow>((subject) => {
    const o = byPath.get(subject.path) ?? null;
    return {
      subject,
      effectiveTitle: clean(o?.title) ?? clean(subject.seoTitle),
      effectiveDescription: clean(o?.description) ?? clean(subject.seoDescription),
      overridden: !!o && (!!clean(o.title) || !!clean(o.description)),
      noindex: !!o?.noindex,
      issues: seoIssues(subject, o),
    };
  });
  const weight = (r: SeoAuditRow) => r.issues.reduce((s, i) => s + (i.severity === "error" ? 10 : 1), 0);
  return rows.sort((a, b) => weight(b) - weight(a) || a.subject.label.localeCompare(b.subject.label, "hu"));
}

export function seoSummary(rows: SeoAuditRow[]) {
  const issueCount = rows.reduce((s, r) => s + r.issues.length, 0);
  return {
    total: rows.length,
    ok: rows.filter((r) => r.issues.length === 0).length,
    withErrors: rows.filter((r) => r.issues.some((i) => i.severity === "error")).length,
    issueCount,
  };
}

/** Normalizált útvonal: vezető perjel, záró perjel és query nélkül. */
export function normalizeSeoPath(raw: string): string {
  const p = raw.trim().split(/[?#]/)[0];
  const withSlash = p.startsWith("/") ? p : `/${p}`;
  return withSlash.length > 1 ? withSlash.replace(/\/+$/, "") : withSlash;
}

/** Nyilvános útvonal tartalomtípus szerint. */
export function contentPath(type: "GUIDE" | "LANDING" | "PAGE", slug: string): string {
  return type === "PAGE" ? `/info/${slug}` : `/utmutatok/${slug}`; // GUIDE és LANDING egyaránt /utmutatok alatt
}

/** Vékony tartalom: útmutató / landing oldalnál a törzs legyen legalább ennyi karakter. */
export const THIN_CONTENT_MIN_CHARS = 300;

export function isThinContent(type: "GUIDE" | "LANDING" | "PAGE", body: string): boolean {
  return (type === "GUIDE" || type === "LANDING") && charLength(body.trim()) < THIN_CONTENT_MIN_CHARS;
}
