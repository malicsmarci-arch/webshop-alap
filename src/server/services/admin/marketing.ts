import "server-only";
import { z } from "zod";
import { couponDraftSchema, type CouponDraft } from "@/domain/marketing/coupon";
import { auditSeo, contentPath, normalizeSeoPath, seoSummary, type SeoSubject } from "@/domain/marketing/seo";
import { audit } from "../../audit";
import { db } from "../../db";
import { NotFoundError, UserError } from "../../errors";

// ---------------------------------------------------------------- Kuponok

export async function listCoupons() {
  const coupons = await db.coupon.findMany({ orderBy: [{ isActive: "desc" }, { createdAt: "desc" }] });
  const stats = await db.couponRedemption.groupBy({ by: ["couponId"], _count: { _all: true }, _sum: { amountNet: true } });
  return coupons.map((c) => {
    const s = stats.find((x) => x.couponId === c.id);
    return { ...c, redemptions: s?._count._all ?? 0, discountTotalNet: s?._sum.amountNet ?? 0 };
  });
}

export async function getCoupon(id: string) {
  const c = await db.coupon.findUnique({ where: { id }, include: { redemptions: { orderBy: { createdAt: "desc" }, take: 50, include: { order: { select: { id: true, number: true, status: true, customerType: true } } } } } });
  if (!c) throw new NotFoundError("A kupon nem található.");
  return c;
}

function couponData(d: CouponDraft) {
  return {
    code: d.code, type: d.type, value: d.value, minOrderNet: d.minOrderNet, maxUses: d.maxUses, perUserLimit: d.perUserLimit,
    validFrom: d.validFrom, validUntil: d.validUntil, categoryIds: d.categoryIds, b2cOnly: d.b2cOnly, isActive: d.isActive, campaign: d.campaign,
  };
}

async function checkCategories(ids: string[]) {
  if (!ids.length) return;
  const n = await db.category.count({ where: { id: { in: ids } } });
  if (n !== ids.length) throw new UserError("Ismeretlen kategória a kupon szűrésében.");
}

export async function createCoupon(raw: unknown, actorId: string) {
  const d = couponDraftSchema.parse(raw);
  await checkCategories(d.categoryIds);
  if (await db.coupon.findUnique({ where: { code: d.code } })) throw new UserError("Ilyen kódú kupon már létezik.");
  const c = await db.coupon.create({ data: couponData(d) });
  await audit({ actorId, action: "coupon.create", entityType: "Coupon", entityId: c.id, after: couponData(d) });
  return c;
}

export async function updateCoupon(id: string, raw: unknown, actorId: string) {
  const d = couponDraftSchema.parse(raw);
  await checkCategories(d.categoryIds);
  const before = await db.coupon.findUnique({ where: { id } });
  if (!before) throw new NotFoundError();
  if (d.code !== before.code) {
    if (before.usedCount > 0) throw new UserError("Már felhasznált kupon kódja nem módosítható.");
    if (await db.coupon.findUnique({ where: { code: d.code } })) throw new UserError("Ilyen kódú kupon már létezik.");
  }
  if (d.maxUses !== null && d.maxUses < before.usedCount) throw new UserError(`A keret nem lehet kisebb a már felhasznált darabszámnál (${before.usedCount}).`);
  await db.coupon.update({ where: { id }, data: couponData(d) });
  const { id: _i, createdAt: _c, usedCount: _u, ...b } = before;
  await audit({ actorId, action: "coupon.update", entityType: "Coupon", entityId: id, before: b, after: couponData(d) });
}

/** Felhasznált kupon nem törölhető (beváltási előzmény), csak kikapcsolható. */
export async function deleteCoupon(id: string, actorId: string) {
  const c = await db.coupon.findUnique({ where: { id }, include: { _count: { select: { redemptions: true } } } });
  if (!c) throw new NotFoundError();
  if (c._count.redemptions > 0 || c.usedCount > 0) throw new UserError("Felhasznált kupon nem törölhető – kapcsolja ki.");
  await db.coupon.delete({ where: { id } });
  await audit({ actorId, action: "coupon.delete", entityType: "Coupon", entityId: id, before: { code: c.code } });
}

export async function setCouponActive(id: string, isActive: boolean, actorId: string) {
  const c = await db.coupon.findUnique({ where: { id } });
  if (!c) throw new NotFoundError();
  await db.coupon.update({ where: { id }, data: { isActive } });
  await audit({ actorId, action: "coupon.toggle", entityType: "Coupon", entityId: id, before: { isActive: c.isActive }, after: { isActive } });
}

// ---------------------------------------------------------------- SEO

export async function seoReport() {
  const [products, categories, pages, overrides] = await Promise.all([
    db.product.findMany({ where: { status: "ACTIVE" }, select: { id: true, slug: true, name: true, seoTitle: true, seoDescription: true, images: { select: { alt: true } } } }),
    db.category.findMany({ where: { isActive: true }, select: { id: true, slug: true, name: true, seoTitle: true, seoDescription: true } }),
    db.contentPage.findMany({ where: { isPublished: true }, select: { id: true, slug: true, type: true, title: true, seoTitle: true, seoDescription: true } }),
    db.seoOverride.findMany({ orderBy: { path: "asc" } }),
  ]);
  const subjects: SeoSubject[] = [
    ...products.map<SeoSubject>((p) => ({ kind: "product", id: p.id, label: p.name, path: `/termek/${p.slug}`, seoTitle: p.seoTitle, seoDescription: p.seoDescription, images: p.images })),
    ...categories.map<SeoSubject>((c) => ({ kind: "category", id: c.id, label: c.name, path: `/termekek/${c.slug}`, seoTitle: c.seoTitle, seoDescription: c.seoDescription })),
    ...pages.map<SeoSubject>((p) => ({ kind: "content", id: p.id, label: p.title, path: contentPath(p.type, p.slug), seoTitle: p.seoTitle, seoDescription: p.seoDescription })),
  ];
  const rows = auditSeo(subjects, overrides);
  return { rows, summary: seoSummary(rows), overrides };
}

export const seoOverrideSchema = z.object({
  path: z.string().trim().min(1, "Adja meg az útvonalat.").max(300).transform(normalizeSeoPath).refine((p) => /^\/[a-z0-9\-/_.]*$/i.test(p), "Csak relatív útvonal (pl. /termekek/slim)."),
  title: z.preprocess((v) => (typeof v === "string" && v.trim() === "" ? null : v), z.string().trim().max(120).nullable().optional()),
  description: z.preprocess((v) => (typeof v === "string" && v.trim() === "" ? null : v), z.string().trim().max(320).nullable().optional()),
  noindex: z.preprocess((v) => v === true || v === "on", z.boolean()),
  canonical: z.preprocess(
    (v) => (typeof v === "string" && v.trim() === "" ? null : v),
    z.string().trim().max(300).refine((c) => c.startsWith("/") || /^https?:\/\//.test(c), "Relatív (/…) vagy teljes (https://…) URL.").nullable().optional(),
  ),
});

export async function upsertSeoOverride(raw: unknown, actorId: string, id?: string) {
  const d = seoOverrideSchema.parse(raw);
  const data = { path: d.path, title: d.title ?? null, description: d.description ?? null, noindex: d.noindex, canonical: d.canonical ?? null };
  const clash = await db.seoOverride.findUnique({ where: { path: d.path } });
  if (clash && clash.id !== id) throw new UserError("Ehhez az útvonalhoz már van felülírás.");
  if (id) {
    const before = await db.seoOverride.findUnique({ where: { id } });
    if (!before) throw new NotFoundError();
    await db.seoOverride.update({ where: { id }, data });
    await audit({ actorId, action: "seo_override.update", entityType: "SeoOverride", entityId: id, before, after: data });
    return id;
  }
  const o = await db.seoOverride.create({ data });
  await audit({ actorId, action: "seo_override.create", entityType: "SeoOverride", entityId: o.id, after: data });
  return o.id;
}

export async function deleteSeoOverride(id: string, actorId: string) {
  const o = await db.seoOverride.findUnique({ where: { id } });
  if (!o) throw new NotFoundError();
  await db.seoOverride.delete({ where: { id } });
  await audit({ actorId, action: "seo_override.delete", entityType: "SeoOverride", entityId: id, before: o });
}

// ---------------------------------------------------------------- Konverzió

/** Dokumentált mérési terv (GA4-kompatibilis nevek) – leírással. */
export const EVENT_PLAN: Array<{ name: string; label: string; trigger: string }> = [
  { name: "product_view", label: "Termékmegtekintés", trigger: "Termékoldal betöltése" },
  { name: "add_to_cart", label: "Kosárba tétel", trigger: "Kosárba gomb" },
  { name: "begin_checkout", label: "Pénztár indítása", trigger: "Pénztár oldal megnyitása nem üres kosárral" },
  { name: "purchase", label: "Vásárlás (fizetve)", trigger: "Sikeres (TESZT) fizetés visszaigazolása" },
  { name: "b2b_registration", label: "Partneri regisztráció", trigger: "B2B regisztráció elküldése" },
];

export const FUNNELS: Array<{ title: string; steps: string[] }> = [
  { title: "Webshop vásárlási tölcsér", steps: ["product_view", "add_to_cart", "begin_checkout", "purchase"] },
];

export async function conversionReport(days = 30, recentLimit = 40) {
  const since = new Date(Date.now() - days * 86_400_000);
  const [grouped, sessions, recent, totalAll] = await Promise.all([
    db.analyticsEvent.groupBy({ by: ["name"], where: { createdAt: { gte: since } }, _count: { _all: true } }),
    db.analyticsEvent.groupBy({ by: ["name", "sessionId"], where: { createdAt: { gte: since }, sessionId: { not: null } } }),
    db.analyticsEvent.findMany({ orderBy: { createdAt: "desc" }, take: recentLimit, select: { id: true, name: true, path: true, isTest: true, createdAt: true, sessionId: true, params: true } }),
    db.analyticsEvent.count(),
  ]);
  const counts: Record<string, number> = Object.fromEntries(grouped.map((g) => [g.name, g._count._all]));
  const uniqueSessions: Record<string, number> = {};
  for (const s of sessions) uniqueSessions[s.name] = (uniqueSessions[s.name] ?? 0) + 1;
  const plan = EVENT_PLAN.map((e) => ({ ...e, count: counts[e.name] ?? 0, sessions: uniqueSessions[e.name] ?? 0 }));
  const funnels = FUNNELS.map((f) => {
    const first = counts[f.steps[0]] ?? 0;
    return {
      title: f.title,
      steps: f.steps.map((name, i) => {
        const count = counts[name] ?? 0;
        const prev = i === 0 ? count : (counts[f.steps[i - 1]] ?? 0);
        return { name, label: EVENT_PLAN.find((e) => e.name === name)?.label ?? name, count, ofPrev: i === 0 || prev === 0 ? null : Math.round((count / prev) * 1000) / 10, ofFirst: first === 0 ? null : Math.round((count / first) * 1000) / 10 };
      }),
    };
  });
  const other = grouped.filter((g) => !EVENT_PLAN.some((e) => e.name === g.name)).map((g) => ({ name: g.name, count: g._count._all }));
  return { days, plan, funnels, other, recent: recent.map((r) => ({ ...r, sessionId: r.sessionId ? `${r.sessionId.slice(0, 8)}…` : null })), totalAll };
}

export async function categoryOptions() {
  return db.category.findMany({ orderBy: { sortOrder: "asc" }, select: { id: true, name: true } });
}
