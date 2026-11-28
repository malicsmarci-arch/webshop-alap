import "server-only";
import { SELLABLE_INVENTORY } from "./inventory";
import { z } from "zod";
import { sendTemplated } from "@/integrations/email";
import { APP_URL } from "@/config/brand";
import { db } from "../db";
import { NotFoundError } from "../errors";
import { audit } from "../audit";
import { notifyStaff } from "./notify";

/**
 * Ügyfélfiók szolgáltatások. Minden függvény a bejelentkezett felhasználó
 * azonosítóját kapja – csak a saját (userId = én) adatok jöhetnek vissza.
 */

// ---------------------------------------------------------------- áttekintés

export async function accountOverview(userId: string) {
  const [orders, favorites, recentOrders] = await Promise.all([
    db.order.count({ where: { userId } }),
    db.favorite.count({ where: { userId } }),
    db.order.findMany({ where: { userId }, orderBy: { placedAt: "desc" }, take: 3, select: { id: true, number: true, status: true, placedAt: true, totalGross: true } }),
  ]);
  return { counts: { orders, favorites }, recentOrders };
}

// ---------------------------------------------------------------- rendelések

export async function myOrders(userId: string) {
  return db.order.findMany({
    where: { userId },
    orderBy: { placedAt: "desc" },
    select: { id: true, number: true, status: true, placedAt: true, totalGross: true, itemsNet: true, shippingMethodCode: true, _count: { select: { items: true } } },
  });
}

export async function myOrder(userId: string, number: string) {
  return db.order.findFirst({
    where: { number, userId },
    include: {
      items: true,
      shipments: { include: { method: { select: { name: true } } } },
      invoices: { select: { number: true, kind: true, isTest: true, createdAt: true } },
      returns: { select: { number: true, type: true, status: true, createdAt: true } },
    },
  });
}

// ---------------------------------------------------------------- kedvencek

export async function myFavorites(userId: string) {
  return db.favorite.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
    include: { product: { include: { category: true, variants: { include: { inventory: SELLABLE_INVENTORY, volumeTiers: true }, orderBy: { sortOrder: "asc" } }, images: { orderBy: { sortOrder: "asc" } } } } },
  });
}

export async function isFavorite(userId: string, productId: string): Promise<boolean> {
  return !!(await db.favorite.findUnique({ where: { userId_productId: { userId, productId } } }));
}

/** Kedvenc be/ki; visszaadja az új állapotot. */
export async function toggleFavorite(userId: string, productId: string): Promise<boolean> {
  const existing = await db.favorite.findUnique({ where: { userId_productId: { userId, productId } } });
  if (existing) {
    await db.favorite.delete({ where: { id: existing.id } });
    return false;
  }
  const product = await db.product.findFirst({ where: { id: productId, status: "ACTIVE" }, select: { id: true } });
  if (!product) throw new NotFoundError("A termék nem található.");
  await db.favorite.upsert({ where: { userId_productId: { userId, productId } }, create: { userId, productId }, update: {} });
  return true;
}

// ---------------------------------------------------------------- címek

export const addressSchema = z.object({
  id: z.string().optional().or(z.literal("")),
  label: z.string().trim().max(60).optional().or(z.literal("")),
  name: z.string().trim().min(2, "Adja meg a nevet.").max(120),
  company: z.string().trim().max(160).optional().or(z.literal("")),
  postalCode: z.string().trim().regex(/^[1-9]\d{3}$/, "Érvénytelen irányítószám."),
  city: z.string().trim().min(2, "Adja meg a települést.").max(80),
  street: z.string().trim().min(3, "Adja meg az utcát és házszámot.").max(160),
  phone: z.string().trim().max(30).optional().or(z.literal("")),
  isDefault: z.coerce.boolean().optional(),
});

export async function myAddresses(userId: string) {
  return db.address.findMany({ where: { userId }, orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }] });
}

export async function saveAddress(userId: string, raw: unknown) {
  const d = addressSchema.parse(raw);
  const data = { label: d.label || null, name: d.name, company: d.company || null, postalCode: d.postalCode, city: d.city, street: d.street, phone: d.phone || null };
  return db.$transaction(async (tx) => {
    const count = await tx.address.count({ where: { userId } });
    const makeDefault = !!d.isDefault || count === 0;
    if (makeDefault) await tx.address.updateMany({ where: { userId }, data: { isDefault: false } });
    if (d.id) {
      const own = await tx.address.findFirst({ where: { id: d.id, userId } });
      if (!own) throw new NotFoundError("A cím nem található.");
      return tx.address.update({ where: { id: own.id }, data: { ...data, ...(makeDefault ? { isDefault: true } : {}) } });
    }
    if (count >= 20) throw new NotFoundError("Legfeljebb 20 cím menthető.");
    return tx.address.create({ data: { ...data, userId, isDefault: makeDefault } });
  });
}

export async function deleteAddress(userId: string, id: string) {
  const own = await db.address.findFirst({ where: { id, userId } });
  if (!own) throw new NotFoundError("A cím nem található.");
  await db.address.delete({ where: { id: own.id } });
  if (own.isDefault) {
    const next = await db.address.findFirst({ where: { userId }, orderBy: { createdAt: "asc" } });
    if (next) await db.address.update({ where: { id: next.id }, data: { isDefault: true } });
  }
}

export async function setDefaultAddress(userId: string, id: string) {
  const own = await db.address.findFirst({ where: { id, userId } });
  if (!own) throw new NotFoundError("A cím nem található.");
  await db.$transaction([db.address.updateMany({ where: { userId }, data: { isDefault: false } }), db.address.update({ where: { id }, data: { isDefault: true } })]);
}

// ---------------------------------------------------------------- profil

export const profileSchema = z.object({
  name: z.string().trim().min(2, "Adja meg a nevét.").max(120),
  phone: z.string().trim().max(30).optional().or(z.literal("")),
  marketingOptIn: z.coerce.boolean().default(false),
});

export async function updateProfile(userId: string, raw: unknown) {
  const d = profileSchema.parse(raw);
  const before = await db.user.findUniqueOrThrow({ where: { id: userId }, select: { name: true, phone: true, marketingOptIn: true } });
  const after = { name: d.name, phone: d.phone || null, marketingOptIn: d.marketingOptIn };
  await db.user.update({ where: { id: userId }, data: after });
  if (before.marketingOptIn !== after.marketingOptIn)
    await audit({ actorId: userId, action: after.marketingOptIn ? "consent.marketing_granted" : "consent.marketing_withdrawn", entityType: "User", entityId: userId, before: { marketingOptIn: before.marketingOptIn }, after: { marketingOptIn: after.marketingOptIn } });
  return after;
}

// ---------------------------------------------------------------- GDPR

/** Saját adatok exportja (GDPR 15. és 20. cikk). Jelszó-hash, munkamenet-tokenek és belső jegyzetek nélkül. */
export async function exportMyData(userId: string) {
  const user = await db.user.findUniqueOrThrow({
    where: { id: userId },
    select: { id: true, email: true, name: true, phone: true, kind: true, marketingOptIn: true, locale: true, createdAt: true, lastLoginAt: true },
  });
  const [addresses, orders, favorites, uploads, memberships, returns, analytics] = await Promise.all([
    db.address.findMany({ where: { userId }, omit: { userId: true } }),
    db.order.findMany({
      where: { userId },
      omit: { internalNote: true, userId: true },
      include: { items: { omit: { unitCostNet: true } }, payments: { select: { provider: true, amountGross: true, status: true, isTest: true, createdAt: true } }, shipments: { select: { status: true, trackingCode: true, scheduledAt: true, deliveredAt: true } }, invoices: { select: { number: true, kind: true, isTest: true, createdAt: true } } },
    }),
    db.favorite.findMany({ where: { userId }, select: { createdAt: true, product: { select: { name: true, sku: true } } } }),
    db.upload.findMany({ where: { ownerId: userId }, select: { id: true, purpose: true, mimeType: true, sizeBytes: true, originalName: true, createdAt: true } }),
    db.partnerMember.findMany({ where: { userId }, select: { role: true, createdAt: true, businessAccount: { select: { companyName: true, taxNumber: true, status: true } } } }),
    db.returnRequest.findMany({ where: { userId }, select: { number: true, type: true, status: true, reason: true, createdAt: true } }),
    db.analyticsEvent.findMany({ where: { userId }, select: { name: true, path: true, createdAt: true }, orderBy: { createdAt: "desc" }, take: 1000 }),
  ]);
  await audit({ actorId: userId, action: "gdpr.data_export", entityType: "User", entityId: userId });
  return {
    exportedAt: new Date().toISOString(),
    notice: "Saját személyes adatainak másolata (GDPR 15. és 20. cikk). A feltöltött fájloknak itt csak a metaadatai szerepelnek.",
    user,
    addresses,
    orders,
    favorites,
    uploads,
    partnerMemberships: memberships,
    returnRequests: returns,
    analyticsEvents: analytics,
  };
}

export const deletionSchema = z.object({ reason: z.string().trim().max(1000).optional().or(z.literal("")), confirm: z.literal(true, { errorMap: () => ({ message: "Erősítse meg a kérést." }) }) });

/**
 * Fióktörlési kérelem: naplózzuk és a munkatársak a jogszabályi megőrzési
 * kötelezettségek (pl. számlák, rendelések) figyelembevételével teljesítik.
 * A rendelések NEM törlődnek automatikusan.
 */
export async function requestAccountDeletion(userId: string, raw: unknown) {
  const d = deletionSchema.parse(raw);
  const user = await db.user.findUniqueOrThrow({ where: { id: userId }, select: { email: true, name: true } });
  const existing = await db.auditLog.findFirst({ where: { action: "gdpr.deletion_requested", entityType: "User", entityId: userId, createdAt: { gte: new Date(Date.now() - 30 * 86_400_000) } } });
  if (existing) return { alreadyRequested: true, requestedAt: existing.createdAt };
  const log = await db.auditLog.create({ data: { actorId: userId, action: "gdpr.deletion_requested", entityType: "User", entityId: userId, after: { reason: d.reason || null } } });
  await sendTemplated(user.email, "account_deletion_request", "Fióktörlési kérelmét megkaptuk", [
    `Kedves ${user.name}!`,
    "Fiókja törlésére vonatkozó kérelmét rögzítettük. Munkatársunk 30 napon belül teljesíti, és e-mailben értesíti.",
    "A számviteli jogszabályok miatt a rendelésekhez és számlákhoz kapcsolódó adatokat a kötelező megőrzési ideig meg kell őriznünk – ezeket a törlés nem érinti.",
  ], { relatedType: "user", relatedId: userId });
  await notifyStaff("customers:read", "account_deletion_request_staff", `Fióktörlési kérelem: ${user.email}`, [
    `Felhasználó: ${user.name} (${user.email})`,
    d.reason ? `Indoklás: ${d.reason}` : "Indoklás nem érkezett.",
    "Teljesítési határidő: 30 nap. A rendelési és számlázási adatok megőrzési kötelezettség alá eshetnek.",
  ], { relatedType: "user", relatedId: userId, cta: { label: "Auditnapló", url: `${APP_URL}/admin/naplo` } });
  return { alreadyRequested: false, requestedAt: log.createdAt };
}

export async function deletionRequestedAt(userId: string): Promise<Date | null> {
  const l = await db.auditLog.findFirst({ where: { action: "gdpr.deletion_requested", entityType: "User", entityId: userId }, orderBy: { createdAt: "desc" } });
  return l?.createdAt ?? null;
}

