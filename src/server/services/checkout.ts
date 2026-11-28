import "server-only";
import { createHmac } from "node:crypto";
import { requireSecret, resolveAppUrl } from "@/config/runtime";
import { z } from "zod";
import { isValidHuTaxNumber } from "@/domain/auth/permissions";
import { calculateTotals } from "@/domain/pricing/pricing";
import { getPaymentProvider } from "@/integrations/payment";
import { sendTemplated } from "@/integrations/email";
import { APP_URL, BRAND, IS_DEMO_ENV } from "@/config/brand";
import { formatHuf } from "@/domain/pricing/pricing";
import { partnerContextOf } from "../auth/guards";
import type { SessionUser } from "../auth/session";
import { db } from "../db";
import { UserError } from "../errors";
import { nextNumber } from "../sequence";
import { loadCoupon, priceCart, type CartRecord } from "./cart";
import { reserve, reserveUpTo } from "./inventory";
import { shippingOptions } from "./shipping";
import { trackServer } from "./analytics";

const address = z.object({
  name: z.string().trim().min(2, "Adja meg a nevet.").max(120),
  company: z.string().trim().max(160).optional().or(z.literal("")),
  postalCode: z.string().trim().regex(/^[1-9]\d{3}$/, "Érvénytelen irányítószám."),
  city: z.string().trim().min(2, "Adja meg a települést.").max(80),
  street: z.string().trim().min(3, "Adja meg az utcát és házszámot.").max(160),
});

export const checkoutSchema = z.object({
  email: z.string().trim().email("Érvénytelen e-mail cím."),
  phone: z.string().trim().min(6, "Adja meg a telefonszámát.").max(30),
  billing: address,
  shippingSame: z.coerce.boolean().default(true),
  shipping: address.optional(),
  taxNumber: z.string().trim().optional().or(z.literal("")),
  shippingMethodCode: z.string().min(1, "Válasszon szállítási módot."),
  paymentMethod: z.enum(["mock_card", "bank_transfer", "cash_on_pickup"]),
  note: z.string().trim().max(1000).optional().or(z.literal("")),
  acceptTerms: z.literal(true, { errorMap: () => ({ message: "Az ÁSZF elfogadása szükséges." }) }),
});
export type CheckoutInput = z.infer<typeof checkoutSchema>;

export interface PlaceOrderResult {
  orderId: string;
  orderNumber: string;
  status: string;
  redirectUrl: string;
}

/** Rendelés leadása – cookie-független mag (integrációs tesztből is hívható). */
export async function placeOrder(cart: CartRecord | null, user: SessionUser | null, raw: unknown): Promise<PlaceOrderResult> {
  const input = checkoutSchema.parse(raw);
  if (!cart || cart.items.length === 0) throw new UserError("A kosár üres.");
  if (input.taxNumber && !isValidHuTaxNumber(input.taxNumber)) throw new UserError("Érvénytelen adószám (formátum: 12345678-1-12).");
  const pc = partnerContextOf(user);
  if (user?.kind === "PARTNER" && pc && pc.role === "VIEWER") throw new UserError("Megtekintő partneri szerepkörrel nem adható le rendelés.");

  const priced = await priceCart(cart, user, null);
  for (const it of priced.items) {
    if (!it.isAvailable) throw new UserError(`„${it.productName} – ${it.variantName}” jelenleg nem rendelhető.`);
    if (it.quantity > it.available && !it.leadTimeDays) throw new UserError(`Készlethiány: „${it.productName} – ${it.variantName}” (elérhető: ${it.available}).`);
  }

  const shipAddr = input.shippingSame ? input.billing : input.shipping;
  if (!shipAddr) throw new UserError("Adja meg a szállítási címet.");
  const options = await shippingOptions(priced.shippingItems, shipAddr.postalCode, priced.totals.itemsNet - priced.totals.discountNet);
  const method = options.find((o) => o.code === input.shippingMethodCode);
  if (!method || !method.available) throw new UserError(method?.reason ?? "A választott szállítási mód nem elérhető.");
  if (input.paymentMethod === "bank_transfer" && !(pc && pc.paymentTermsDays > 0) && !method.requiresQuote)
    throw new UserError("Átutalásos fizetés jelenleg partnereknek érhető el.");
  if (input.paymentMethod === "cash_on_pickup" && method.kind !== "PICKUP") throw new UserError("Helyszíni fizetés csak személyes átvételnél választható.");

  const coupon = await loadCoupon(cart.couponCode, user?.id);
  const totals = calculateTotals({ lines: priced.items.map((i) => ({ variantId: i.variantId, categoryId: i.line.categoryId, quantity: i.quantity, listPriceNet: i.line.listPriceNet, vatRate: i.line.vatRate, volumeTiers: i.line.volumeTiers })), ctx: priced.ctx, coupon, shippingNet: method.requiresQuote ? null : method.priceNet });

  const status = method.requiresQuote
    ? "AWAITING_SHIPPING_QUOTE"
    : input.paymentMethod === "bank_transfer"
      ? "AWAITING_TRANSFER"
      : "PENDING_PAYMENT";

  // bekerülési ár (fedezethez): a változat legutóbbi, egységárral rögzített bevételezése
  const costs = await db.stockMovement.findMany({
    where: { variantId: { in: priced.items.map((i) => i.variantId) }, type: "RECEIPT", unitCostNet: { not: null } },
    orderBy: { createdAt: "desc" },
    distinct: ["variantId"],
    select: { variantId: true, unitCostNet: true },
  });

  const order = await db.$transaction(async (tx) => {
    const number = await nextNumber(BRAND.documents.order, tx);
    const created = await tx.order.create({
      data: {
        number,
        status,
        customerType: priced.ctx.customerType,
        userId: user?.id,
        businessAccountId: priced.ctx.businessAccountId,
        email: input.email,
        phone: input.phone,
        customerName: input.billing.name,
        billingAddress: input.billing,
        shippingAddress: shipAddr,
        taxNumber: input.taxNumber || null,
        shippingMethodCode: method.code,
        shippingNet: totals.shippingNet,
        itemsNet: totals.itemsNet,
        discountNet: totals.discountNet,
        vatAmount: totals.vatAmount,
        totalGross: totals.totalGross,
        couponCode: totals.coupon?.applied ? totals.coupon.code : null,
        paymentMethod: input.paymentMethod,
        customerNote: input.note || null,
        isTest: IS_DEMO_ENV,
        items: {
          create: totals.lines.map((l, i) => ({
            variantId: l.variantId,
            sku: priced.items[i].sku,
            name: `${priced.items[i].productName} – ${priced.items[i].variantName}`,
            quantity: l.quantity,
            unitPriceNet: l.unitPriceNet,
            listPriceNet: l.listPriceNet,
            vatRate: l.vatRate,
            lineNet: l.lineNet - l.discountNet,
            unitCostNet: costs.find((c) => c.variantId === l.variantId)?.unitCostNet ?? null,
          })),
        },
        events: { create: { type: "status_change", message: `Rendelés leadva (${status})` } },
      },
    });

    // Készletfoglalás a tranzakción belül. Az ígéret itt dől el, nem a korábbi (tranzakción kívüli)
    // olvasásnál: átfutási idő nélküli tételnél a TELJES mennyiséget le kell foglalni, különben a
    // rendelés (kuponnal, sorszámmal együtt) visszagörgetődik. Utánrendelhető tételnél a szabad
    // készletet foglaljuk, a többi beszerzésre vár.
    for (const it of priced.items) {
      if (!it.leadTimeDays) {
        const reserved = await reserve(tx, it.variantId, it.quantity, `ORDER:${number}`);
        if (reserved < it.quantity) throw new UserError(`Készlethiány: „${it.productName} – ${it.variantName}” időközben elfogyott. Kérjük, frissítse a kosarat.`);
        continue;
      }
      const reserved = await reserveUpTo(tx, it.variantId, it.quantity, `ORDER:${number}`);
      if (reserved < it.quantity)
        await tx.orderEvent.create({ data: { orderId: created.id, type: "note", message: `${it.sku}: ${it.quantity - reserved} egység beszerzésre vár (átfutás: ${it.leadTimeDays} nap).` } });
    }

    if (totals.coupon?.applied && coupon) {
      const c = await tx.coupon.findUniqueOrThrow({ where: { code: coupon.code } });
      const ok = await tx.$executeRaw`UPDATE "Coupon" SET "usedCount" = "usedCount" + 1 WHERE "id" = ${c.id} AND ("maxUses" IS NULL OR "usedCount" < "maxUses")`;
      if (ok === 0) throw new UserError("A kupon felhasználási kerete időközben elfogyott.");
      await tx.couponRedemption.create({ data: { couponId: c.id, orderId: created.id, userId: user?.id, amountNet: totals.discountNet } });
    }
    await tx.cartItem.deleteMany({ where: { cartId: cart.id } });
    await tx.cart.update({ where: { id: cart.id }, data: { couponCode: null } });
    return created;
  });

  let redirectUrl = `/rendeles/${order.number}?t=${encodeURIComponent(orderAccessToken(order.id))}`;
  if (status === "PENDING_PAYMENT" && input.paymentMethod === "mock_card" && order.totalGross !== null) {
    const pay = await startPayment(order.id);
    redirectUrl = pay.redirectUrl;
  }

  await sendTemplated(input.email, "order_confirmation", `Rendelés rögzítve: ${order.number}`, [
    `Köszönjük a rendelését! Rendelésszám: ${order.number}.`,
    status === "AWAITING_SHIPPING_QUOTE"
      ? "A küldemény mérete miatt egyedi fuvardíjat adunk – munkatársunk hamarosan jelentkezik. Fizetni csak a végleges összeg elfogadása után kell."
      : `Fizetendő: ${formatHuf(order.totalGross)} (bruttó).`,
  ], { relatedType: "order", relatedId: order.id, cta: { label: "Rendelés megtekintése", url: `${APP_URL}/rendeles/${order.number}?t=${encodeURIComponent(orderAccessToken(order.id))}` } });

  await trackServer("purchase_placed", { order: order.number, value: order.totalGross, status }, user?.id);
  return { orderId: order.id, orderNumber: order.number, status, redirectUrl };
}

/** Vendég rendelés-megtekintő token (HMAC a rendelés azonosítójára). */
export function orderAccessToken(orderId: string): string {
  return createHmac("sha256", requireSecret("SESSION_SECRET")).update(`order:${orderId}`).digest("base64url").slice(0, 32);
}

export async function startPayment(orderId: string) {
  const order = await db.order.findUniqueOrThrow({ where: { id: orderId } });
  if (order.status !== "PENDING_PAYMENT" || order.totalGross === null) throw new UserError("A rendelés jelenleg nem fizethető.");
  const provider = getPaymentProvider();
  const base = resolveAppUrl() ?? APP_URL;
  const returnUrl = `${base}/rendeles/${order.number}?t=${encodeURIComponent(orderAccessToken(order.id))}`;
  const res = await provider.createPayment({ orderId, orderNumber: order.number, amountGross: order.totalGross, currency: "HUF", customerEmail: order.email, returnUrl });
  await db.payment.create({ data: { orderId, provider: provider.key, providerRef: res.providerRef, amountGross: order.totalGross, isTest: provider.isTestMode } });
  return res;
}

export { handlePaymentEvent, reconcilePendingPayments, syncPaymentState } from "./payments";
