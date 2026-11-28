import "server-only";
import { z } from "zod";
import { boundedArray } from "@/lib/zod-bounded";
import { findUnverifiedMarketingClaims } from "@/domain/catalog/claims";
import { contentPath, isThinContent, seoIssues, THIN_CONTENT_MIN_CHARS } from "@/domain/marketing/seo";
import { audit } from "../../audit";
import { db } from "../../db";
import { NotFoundError, UserError } from "../../errors";

const nullable = (max: number) => z.preprocess((v) => (typeof v === "string" && v.trim() === "" ? null : v), z.string().trim().max(max).nullable().optional());

export const contentSchema = z.object({
  slug: z.string().trim().toLowerCase().min(2, "Adja meg az URL-azonosítót.").max(120).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Csak ékezet nélküli kisbetű, szám és kötőjel (pl. tv-fal-otletek)."),
  type: z.enum(["GUIDE", "LANDING", "PAGE"], { errorMap: () => ({ message: "Válasszon típust." }) }),
  title: z.string().trim().min(3, "Adja meg a címet.").max(160),
  excerpt: nullable(400),
  body: z.string().max(60_000, "A szöveg túl hosszú."),
  seoTitle: nullable(120),
  seoDescription: nullable(320),
  keywords: z.preprocess((v) => (typeof v === "string" ? v.split(/[,\n]/).map((k) => k.trim()).filter(Boolean) : v), boundedArray(z.string().max(80), 30).default([])),
  isPublished: z.preprocess((v) => v === true || v === "on", z.boolean()),
  authorName: nullable(120),
});
export type ContentDraft = z.infer<typeof contentSchema>;

export class UnverifiedClaimError extends UserError {
  constructor(readonly hints: string[]) {
    super(`Mentés blokkolva – igazolás nélküli állítás: ${hints.join("; ")}. Fogalmazza át a szöveget, vagy szerezze be az igazoló dokumentumot.`);
  }
}

export const CONTENT_TYPE_LABEL = { GUIDE: "Útmutató", LANDING: "Landing oldal", PAGE: "Statikus oldal" } as const;

export async function listContent(f: { type?: string; q?: string }) {
  const q = f.q?.trim();
  const rows = await db.contentPage.findMany({
    where: {
      ...(f.type === "GUIDE" || f.type === "LANDING" || f.type === "PAGE" ? { type: f.type } : {}),
      ...(q ? { OR: [{ title: { contains: q, mode: "insensitive" } }, { slug: { contains: q, mode: "insensitive" } }] } : {}),
    },
    orderBy: [{ type: "asc" }, { updatedAt: "desc" }],
    select: { id: true, slug: true, type: true, title: true, isPublished: true, publishedAt: true, updatedAt: true, seoTitle: true, seoDescription: true, body: true },
  });
  return rows.map(({ body, ...r }) => ({
    ...r,
    path: contentPath(r.type, r.slug),
    bodyLength: [...body].length,
    thin: isThinContent(r.type, body),
    seoIssueCount: seoIssues({ kind: "content", id: r.id, label: r.title, path: "", seoTitle: r.seoTitle, seoDescription: r.seoDescription }).length,
    riskyClaims: findUnverifiedMarketingClaims(`${r.title}\n${body}`).length,
  }));
}

export async function getContent(id: string) {
  const p = await db.contentPage.findUnique({ where: { id } });
  if (!p) throw new NotFoundError("Az oldal nem található.");
  return p;
}

/**
 * Mentés előtti ellenőrzés:
 *  - kockázatos egészségügyi / biztonsági állítás igazolás nélkül → BLOKKOL (domain/catalog/claims.ts).
 *    Kivétel: `allowEducational` – csak `claims:verify` jogosultsággal, magyarázó szakmai
 *    szövegnél (pl. „mit jelent a HEMA-allergia?”), naplózva.
 *  - útmutató / landing 300 karakter alatt → figyelmeztet (vékony tartalom), nem blokkol.
 */
export function checkContent(d: Pick<ContentDraft, "type" | "title" | "excerpt" | "body" | "seoTitle" | "seoDescription">) {
  const text = [d.title, d.excerpt, d.body, d.seoTitle, d.seoDescription].filter(Boolean).join("\n");
  const risky = findUnverifiedMarketingClaims(text);
  const warnings: string[] = [];
  if (isThinContent(d.type, d.body)) warnings.push(`Vékony tartalom: a szöveg ${[...d.body.trim()].length} karakter (javasolt legalább ${THIN_CONTENT_MIN_CHARS}).`);
  return { risky, warnings };
}

export interface SaveContentOptions {
  /** csak claims:verify jogosultsággal adható meg (actionben ellenőrizve) */
  allowEducational?: boolean;
}

export async function saveContent(raw: unknown, actorId: string, id?: string, opts: SaveContentOptions = {}) {
  const d = contentSchema.parse(raw);
  const { risky, warnings } = checkContent(d);
  if (risky.length && !opts.allowEducational) throw new UnverifiedClaimError(risky);
  const clash = await db.contentPage.findUnique({ where: { slug: d.slug } });
  if (clash && clash.id !== id) throw new UserError("Ez az URL-azonosító már foglalt.");
  const before = id ? await db.contentPage.findUnique({ where: { id } }) : null;
  if (id && !before) throw new NotFoundError();
  const data = {
    slug: d.slug, type: d.type, title: d.title, excerpt: d.excerpt ?? null, body: d.body, seoTitle: d.seoTitle ?? null, seoDescription: d.seoDescription ?? null,
    keywords: d.keywords, isPublished: d.isPublished, authorName: d.authorName ?? null,
    publishedAt: d.isPublished ? (before?.publishedAt ?? new Date()) : null,
  };
  const page = id ? await db.contentPage.update({ where: { id }, data }) : await db.contentPage.create({ data });
  const summary = (p: typeof data | NonNullable<typeof before>) => ({ slug: p.slug, type: p.type, title: p.title, isPublished: p.isPublished, seoTitle: p.seoTitle, seoDescription: p.seoDescription, keywords: p.keywords, bodyLength: p.body.length });
  await audit({
    actorId,
    action: id ? "content.update" : "content.create",
    entityType: "ContentPage",
    entityId: page.id,
    before: before ? summary(before) : null,
    after: { ...summary(data), ...(risky.length ? { claimOverride: risky } : {}) },
  });
  return { page, warnings: risky.length ? [...warnings, `Szakmai magyarázó szövegként jóváhagyva (naplózva): ${risky.join("; ")}`] : warnings };
}

export async function setPublished(id: string, isPublished: boolean, actorId: string, opts: SaveContentOptions = {}) {
  const p = await db.contentPage.findUnique({ where: { id } });
  if (!p) throw new NotFoundError();
  if (isPublished) {
    const { risky } = checkContent(p);
    if (risky.length && !opts.allowEducational) throw new UnverifiedClaimError(risky);
  }
  await db.contentPage.update({ where: { id }, data: { isPublished, publishedAt: isPublished ? (p.publishedAt ?? new Date()) : null } });
  await audit({ actorId, action: "content.publish", entityType: "ContentPage", entityId: id, before: { isPublished: p.isPublished }, after: { isPublished } });
}

export async function deleteContent(id: string, actorId: string) {
  const p = await db.contentPage.findUnique({ where: { id } });
  if (!p) throw new NotFoundError();
  if (p.isPublished) throw new UserError("Publikált oldal nem törölhető – előbb vonja vissza a publikálást.");
  await db.contentPage.delete({ where: { id } });
  await audit({ actorId, action: "content.delete", entityType: "ContentPage", entityId: id, before: { slug: p.slug, title: p.title } });
}
