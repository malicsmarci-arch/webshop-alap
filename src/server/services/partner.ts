import "server-only";
import { randomInt } from "node:crypto";
import { z } from "zod";
import { ForbiddenError, isValidHuTaxNumber, partnerCan, type PartnerAction, type PartnerRole } from "@/domain/auth/permissions";
import { resolveUnitPrice, type PricingContext } from "@/domain/pricing/pricing";
import { normalizeHuTaxNumber, PARTNER_TYPES } from "@/domain/partner/labels";
import { sendTemplated } from "@/integrations/email";
import { APP_URL } from "@/config/brand";
import { hashPassword, passwordIssues } from "../auth/password";
import { db } from "../db";
import { NotFoundError, UserError } from "../errors";
import { audit } from "../audit";
import { addItem } from "./cart";
import { trackServer } from "./analytics";
import { notifyStaff } from "./notify";

/**
 * B2B partneri szolgáltatások. MINDEN függvény a hívó partneri kontextusából
 * (requirePartner) kapott `businessAccountId`-vel szűr – más partner adata
 * soha nem jöhet vissza, és a szerepkör-ellenőrzés (partnerCan) itt is lefut.
 */
export interface PartnerScope {
  businessAccountId: string;
  role: PartnerRole;
  user: { id: string };
}

function assertCan(ctx: PartnerScope, action: PartnerAction) {
  if (!partnerCan(ctx.role, action)) throw new ForbiddenError("A partneri szerepköre ehhez nem elegendő.");
}

// ---------------------------------------------------------------- regisztráció

const postal = z.string().trim().regex(/^[1-9]\d{3}$/, "Érvénytelen irányítószám.");

export const billingSchema = z.object({
  postalCode: postal,
  city: z.string().trim().min(2, "Adja meg a települést.").max(80),
  street: z.string().trim().min(3, "Adja meg az utcát és házszámot.").max(160),
});

const optionalText = (max: number) => z.string().trim().max(max).optional().or(z.literal("")).transform((v) => v || null);

const euVat = z
  .string()
  .trim()
  .transform((v) => v.replace(/[\s.-]/g, "").toUpperCase())
  .refine((v) => v === "" || /^[A-Z]{2}[0-9A-Z]{8,12}$/.test(v), "Érvénytelen közösségi adószám (pl. HU12345678).")
  .transform((v) => v || null)
  .optional();

const website = z
  .string()
  .trim()
  .max(200)
  .optional()
  .or(z.literal(""))
  .transform((v) => (v ? (/^https?:\/\//i.test(v) ? v : `https://${v}`) : null))
  .refine((v) => v === null || /^https?:\/\/[^\s/$.?#].[^\s]*$/i.test(v), "Érvénytelen weboldal-cím.");

export const partnerRegistrationSchema = z.object({
  companyName: z.string().trim().min(2, "Adja meg a cégnevet.").max(160),
  taxNumber: z
    .string()
    .trim()
    .refine((v) => isValidHuTaxNumber(v), "Érvénytelen adószám (formátum: 12345678-1-12).")
    .transform(normalizeHuTaxNumber),
  euVatNumber: euVat,
  registrationNumber: optionalText(40),
  type: z.enum(PARTNER_TYPES, { errorMap: () => ({ message: "Válassza ki a tevékenységi kört." }) }),
  billing: billingSchema,
  website,
  contactName: z.string().trim().min(2, "Adja meg a kapcsolattartó nevét.").max(120),
  email: z.string().trim().toLowerCase().email("Érvénytelen e-mail cím."),
  phone: z.string().trim().min(6, "Adja meg a telefonszámot.").max(30),
  password: z.string().superRefine((v, ctx) => passwordIssues(v).forEach((m) => ctx.addIssue({ code: "custom", message: m }))),
  message: optionalText(1000),
  privacy: z.literal(true, { errorMap: () => ({ message: "Az adatkezelési tájékoztató elfogadása szükséges." }) }),
  terms: z.literal(true, { errorMap: () => ({ message: "A partneri feltételek elfogadása szükséges." }) }),
});

/** Partneri regisztráció: PARTNER felhasználó + PENDING cég + ADMIN tagság. Jóváhagyásig B2C árazás. */
export async function registerPartner(raw: unknown) {
  const d = partnerRegistrationSchema.parse(raw);
  if (await db.user.findUnique({ where: { email: d.email } })) throw new UserError("Ezzel az e-mail címmel már van fiók. Lépjen be, vagy használjon másik címet.");
  // azonos adózó (törzsszám = első 8 számjegy) csak egyszer regisztrálhat
  if (await db.businessAccount.findFirst({ where: { taxNumber: { startsWith: d.taxNumber.slice(0, 8) } } }))
    throw new UserError("Ezzel az adószámmal már regisztráltak partneri fiókot. Kérje a cég adminisztrátorát, hogy vegye fel ügyintézőként.");

  const passwordHash = await hashPassword(d.password);
  const { user, account } = await db.$transaction(async (tx) => {
    const user = await tx.user.create({ data: { email: d.email, name: d.contactName, phone: d.phone, passwordHash, kind: "PARTNER" } });
    const account = await tx.businessAccount.create({
      data: {
        companyName: d.companyName,
        taxNumber: d.taxNumber,
        euVatNumber: d.euVatNumber ?? null,
        registrationNumber: d.registrationNumber,
        type: d.type,
        status: "PENDING",
        billingAddress: d.billing,
        website: d.website,
        notes: d.message ? `Regisztrációs üzenet: ${d.message}` : null,
        members: { create: { userId: user.id, role: "ADMIN" } },
      },
    });
    await audit({ actorId: user.id, action: "partner.register", entityType: "BusinessAccount", entityId: account.id, after: { companyName: d.companyName, taxNumber: d.taxNumber, type: d.type } }, tx);
    return { user, account };
  });

  await sendTemplated(d.email, "partner_registration", "Partneri regisztráció beérkezett", [
    `Köszönjük, hogy regisztrálta a(z) ${d.companyName} céget partnerprogramunkba.`,
    "Munkatársunk ellenőrzi a cégadatokat, és jellemzően 1–2 munkanapon belül jóváhagyja a fiókot. Addig a webshopban lakossági árakat lát.",
    "A jóváhagyásról e-mailben értesítjük.",
  ], { relatedType: "business_account", relatedId: account.id, cta: { label: "Partneri fiók állapota", url: `${APP_URL}/partner` } });
  await notifyStaff("partners:approve", "partner_registration_staff", `Új partneri regisztráció: ${d.companyName}`, [
    `Cég: ${d.companyName} (${d.taxNumber})`,
    `Kapcsolattartó: ${d.contactName}, ${d.email}, ${d.phone}`,
    "A fiók jóváhagyásra vár az adminban (B2B partnerek).",
  ], { relatedType: "business_account", relatedId: account.id, cta: { label: "Megnyitás az adminban", url: `${APP_URL}/admin/partnerek` } });
  await trackServer("b2b_registration", { type: d.type }, user.id);
  return { user, account };
}

// ---------------------------------------------------------------- áttekintés

export async function partnerAccount(ctx: PartnerScope) {
  return db.businessAccount.findUniqueOrThrow({
    where: { id: ctx.businessAccountId },
    select: { id: true, companyName: true, taxNumber: true, euVatNumber: true, registrationNumber: true, type: true, status: true, billingAddress: true, website: true, paymentTermsDays: true, approvedAt: true, isDemo: true, priceList: { select: { name: true, defaultDiscountPct: true, isDemo: true } } },
  });
}

export async function partnerDashboard(ctx: PartnerScope) {
  const where = { businessAccountId: ctx.businessAccountId };
  const [account, orders, counts] = await Promise.all([
    partnerAccount(ctx),
    db.order.findMany({ where, orderBy: { placedAt: "desc" }, take: 5, select: { id: true, number: true, status: true, placedAt: true, totalGross: true, itemsNet: true, discountNet: true } }),
    Promise.all([db.order.count({ where }), db.partnerMember.count({ where })]),
  ]);
  return { account, orders, counts: { orders: counts[0], members: counts[1] } };
}

// ---------------------------------------------------------------- rendelések

export async function partnerOrders(ctx: PartnerScope) {
  return db.order.findMany({
    where: { businessAccountId: ctx.businessAccountId },
    orderBy: { placedAt: "desc" },
    select: { id: true, number: true, status: true, placedAt: true, itemsNet: true, discountNet: true, shippingNet: true, totalGross: true, customerName: true, email: true, user: { select: { name: true } }, _count: { select: { items: true } } },
  });
}

export async function partnerOrder(ctx: PartnerScope, number: string) {
  return db.order.findFirst({
    where: { number, businessAccountId: ctx.businessAccountId },
    include: { items: true, shipments: { include: { method: { select: { name: true } } } }, invoices: { select: { number: true, kind: true, isTest: true, createdAt: true } }, user: { select: { name: true, email: true } } },
  });
}

// ---------------------------------------------------------------- árlista

/** Hatályos partneri egységárak minden aktív variánsra (1 egységre). A ctx-et pricingContextFor() adja. */
export async function partnerPriceList(pricing: PricingContext) {
  const variants = await db.productVariant.findMany({
    where: { product: { status: "ACTIVE" } },
    include: { volumeTiers: true, product: { select: { name: true, slug: true, categoryId: true, vatRate: true, sellUnit: true, unitsPerPack: true, isDemo: true, sortOrder: true, category: { select: { name: true, sortOrder: true } } } } },
  });
  variants.sort((a, b) => a.product.category.sortOrder - b.product.category.sortOrder || a.product.sortOrder - b.product.sortOrder || a.product.name.localeCompare(b.product.name, "hu") || a.sortOrder - b.sortOrder);
  return variants.map((v) => {
    const tiers = v.volumeTiers.map((t) => ({ minQty: t.minQty, discountPct: t.discountPct, audience: t.audience as "ALL" | "B2B" }));
    const r = resolveUnitPrice({ variantId: v.id, categoryId: v.product.categoryId, quantity: 1, listPriceNet: v.priceNet, vatRate: v.product.vatRate, volumeTiers: tiers }, pricing);
    return {
      variantId: v.id,
      sku: v.sku,
      productName: v.product.name,
      productSlug: v.product.slug,
      categoryName: v.product.category.name,
      variantName: v.name,
      colorHex: v.colorHex,
      sellUnit: v.product.sellUnit,
      unitsPerPack: v.product.unitsPerPack,
      listPriceNet: v.priceNet,
      partnerPriceNet: r.unitPriceNet,
      discountPct: r.discountPct,
      rule: r.rule,
      vatRate: v.product.vatRate,
      isAvailable: v.isAvailable,
      isDemo: v.isDemo || v.product.isDemo,
      volumeTiers: tiers.filter((t) => t.audience === "ALL" || pricing.customerType === "B2B").sort((a, b) => a.minQty - b.minQty),
    };
  });
}

// ---------------------------------------------------------------- gyorsrendelés

export const quickOrderSchema = z.object({
  lines: z
    .array(z.object({ sku: z.string().trim().min(1, "Adja meg a cikkszámot.").max(60), quantity: z.coerce.number().int("Egész mennyiséget adjon meg.").min(1, "A mennyiség legalább 1.").max(500, "Legfeljebb 500 egység soronként.") }))
    .min(1, "Adjon meg legalább egy tételt.")
    .max(100, "Egyszerre legfeljebb 100 sor adható meg."),
});

/** Gyorsrendelés cikkszám + mennyiség alapján – a tételek a (partneri) kosárba kerülnek. */
export async function quickOrder(ctx: PartnerScope, raw: unknown, add: (i: { variantId: string; quantity: number }) => Promise<unknown> = (i) => addItem(i)) {
  assertCan(ctx, "order");
  const { lines } = quickOrderSchema.parse(raw);
  const merged = new Map<string, number>();
  for (const l of lines) {
    const sku = l.sku.toUpperCase();
    merged.set(sku, (merged.get(sku) ?? 0) + l.quantity);
  }
  const skus = [...merged.keys()];
  const variants = await db.productVariant.findMany({ where: { sku: { in: skus, mode: "insensitive" } }, include: { product: { select: { status: true, name: true } } } });
  const bySku = new Map(variants.map((v) => [v.sku.toUpperCase(), v]));
  const unknown = skus.filter((s) => !bySku.get(s) || bySku.get(s)!.product.status !== "ACTIVE");
  if (unknown.length) throw new UserError(`Ismeretlen vagy nem rendelhető cikkszám: ${unknown.join(", ")}`);
  const unavailable = skus.filter((s) => !bySku.get(s)!.isAvailable);
  if (unavailable.length) throw new UserError(`Jelenleg nem rendelhető dekor: ${unavailable.join(", ")}`);
  for (const s of skus) if (merged.get(s)! > 500) throw new UserError(`${s}: legfeljebb 500 egység rendelhető egy tételben.`);

  const added: Array<{ sku: string; name: string; quantity: number }> = [];
  for (const s of skus) {
    const v = bySku.get(s)!;
    await add({ variantId: v.id, quantity: merged.get(s)! });
    added.push({ sku: v.sku, name: `${v.product.name} – ${v.name}`, quantity: merged.get(s)! });
  }
  return { added };
}

// ---------------------------------------------------------------- ügyintézők

export async function listMembers(ctx: PartnerScope) {
  return db.partnerMember.findMany({
    where: { businessAccountId: ctx.businessAccountId },
    orderBy: [{ role: "asc" }, { createdAt: "asc" }],
    include: { user: { select: { id: true, name: true, email: true, phone: true, lastLoginAt: true, isActive: true } } },
  });
}

const roleEnum = z.enum(["ADMIN", "BUYER", "VIEWER"]);

export const addMemberSchema = z.object({
  name: z.string().trim().min(2, "Adja meg a nevet.").max(120),
  email: z.string().trim().toLowerCase().email("Érvénytelen e-mail cím."),
  phone: z.string().trim().max(30).optional().or(z.literal("")),
  role: roleEnum,
});

/** Ideiglenes jelszó (egyszer jelenik meg) – megfelel a jelszószabálynak. */
export function temporaryPassword(): string {
  const alphabet = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ";
  const digits = "23456789";
  let s = "";
  for (let i = 0; i < 10; i++) s += alphabet[randomInt(alphabet.length)];
  s += "-";
  for (let i = 0; i < 4; i++) s += digits[randomInt(digits.length)];
  return s;
}

export async function addMember(ctx: PartnerScope, raw: unknown) {
  assertCan(ctx, "manage_members");
  const d = addMemberSchema.parse(raw);
  if (await db.user.findUnique({ where: { email: d.email } })) throw new UserError("Ezzel az e-mail címmel már létezik fiók – kérjük, adjon meg másik címet.");
  const tempPassword = temporaryPassword();
  const account = await db.businessAccount.findUniqueOrThrow({ where: { id: ctx.businessAccountId }, select: { companyName: true } });
  const member = await db.$transaction(async (tx) => {
    const user = await tx.user.create({ data: { email: d.email, name: d.name, phone: d.phone || null, kind: "PARTNER", passwordHash: await hashPassword(tempPassword) } });
    const m = await tx.partnerMember.create({ data: { userId: user.id, businessAccountId: ctx.businessAccountId, role: d.role } });
    await audit({ actorId: ctx.user.id, action: "partner.member_add", entityType: "PartnerMember", entityId: m.id, after: { email: d.email, role: d.role, businessAccountId: ctx.businessAccountId } }, tx);
    return m;
  });
  await sendTemplated(d.email, "partner_member_invite", `Meghívás: ${account.companyName} partneri fiók`, [
    `${account.companyName} ügyintézőként felvette Önt a partneri fiókba.`,
    "Az ideiglenes jelszót a cég adminisztrátora adja át Önnek. Első belépés után kérjük, változtassa meg.",
  ], { relatedType: "partner_member", relatedId: member.id, cta: { label: "Belépés", url: `${APP_URL}/belepes?next=/partner` } });
  return { memberId: member.id, tempPassword };
}

async function memberOf(ctx: PartnerScope, memberId: string) {
  const m = await db.partnerMember.findFirst({ where: { id: memberId, businessAccountId: ctx.businessAccountId } });
  if (!m) throw new NotFoundError("Az ügyintéző nem található.");
  return m;
}

export async function changeMemberRole(ctx: PartnerScope, memberId: string, roleRaw: unknown) {
  assertCan(ctx, "manage_members");
  const role = roleEnum.parse(roleRaw);
  return db.$transaction(async (tx) => {
    const m = await tx.partnerMember.findFirst({ where: { id: memberId, businessAccountId: ctx.businessAccountId } });
    if (!m) throw new NotFoundError("Az ügyintéző nem található.");
    if (m.role === role) return m;
    if (m.role === "ADMIN") {
      const admins = await tx.partnerMember.count({ where: { businessAccountId: ctx.businessAccountId, role: "ADMIN" } });
      if (admins <= 1) throw new UserError("Legalább egy adminisztrátor ügyintézőnek maradnia kell.");
    }
    const updated = await tx.partnerMember.update({ where: { id: m.id }, data: { role } });
    await audit({ actorId: ctx.user.id, action: "partner.member_role", entityType: "PartnerMember", entityId: m.id, before: { role: m.role }, after: { role } }, tx);
    return updated;
  });
}

export async function removeMember(ctx: PartnerScope, memberId: string) {
  assertCan(ctx, "manage_members");
  await memberOf(ctx, memberId);
  return db.$transaction(async (tx) => {
    const m = await tx.partnerMember.findFirstOrThrow({ where: { id: memberId, businessAccountId: ctx.businessAccountId } });
    if (m.role === "ADMIN") {
      const admins = await tx.partnerMember.count({ where: { businessAccountId: ctx.businessAccountId, role: "ADMIN" } });
      if (admins <= 1) throw new UserError("Az utolsó adminisztrátor nem távolítható el.");
    }
    await tx.partnerMember.delete({ where: { id: m.id } });
    // a munkamenetek megszüntetése: a volt ügyintéző azonnal elveszíti a hozzáférést
    await tx.session.deleteMany({ where: { userId: m.userId } });
    await audit({ actorId: ctx.user.id, action: "partner.member_remove", entityType: "PartnerMember", entityId: m.id, before: { userId: m.userId, role: m.role, businessAccountId: m.businessAccountId } }, tx);
  });
}

// ---------------------------------------------------------------- dokumentumok, cégadatok

export async function partnerDocuments(ctx: PartnerScope) {
  return db.partnerDocument.findMany({
    where: { businessAccountId: ctx.businessAccountId },
    orderBy: { createdAt: "desc" },
    include: { upload: { select: { id: true, mimeType: true, sizeBytes: true, originalName: true } } },
  });
}

export const companySchema = z.object({
  companyName: z.string().trim().min(2, "Adja meg a cégnevet.").max(160),
  euVatNumber: euVat,
  registrationNumber: optionalText(40),
  website,
  billing: billingSchema,
});

/** Cégadatok szerkesztése (csak partneri ADMIN). Az adószám nem módosítható. */
export async function updateCompany(ctx: PartnerScope, raw: unknown) {
  assertCan(ctx, "edit_company");
  const d = companySchema.parse(raw);
  const before = await db.businessAccount.findUniqueOrThrow({ where: { id: ctx.businessAccountId }, select: { companyName: true, euVatNumber: true, registrationNumber: true, website: true, billingAddress: true } });
  const after = { companyName: d.companyName, euVatNumber: d.euVatNumber ?? null, registrationNumber: d.registrationNumber, website: d.website, billingAddress: d.billing };
  await db.businessAccount.update({ where: { id: ctx.businessAccountId }, data: after });
  await audit({ actorId: ctx.user.id, action: "partner.company_update", entityType: "BusinessAccount", entityId: ctx.businessAccountId, before, after });
  return after;
}

/** Gyorsrendeléshez ajánlott cikkszámok (aktív, rendelhető variánsok). */
export async function orderableSkus() {
  const variants = await db.productVariant.findMany({ where: { product: { status: "ACTIVE" }, isAvailable: true }, select: { sku: true, name: true, product: { select: { name: true } } }, orderBy: { sku: "asc" } });
  return variants.map((v) => ({ sku: v.sku, label: `${v.product.name} – ${v.name}` }));
}
