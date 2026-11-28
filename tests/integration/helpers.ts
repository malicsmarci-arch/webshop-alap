import { db } from "@/server/db";
import type { SessionUser } from "@/server/auth/session";
import { cartInclude } from "@/server/services/cart";

/** Felhasználó betöltése a SessionUser alakjában (cookie nélkül, tesztekhez). */
export async function sessionUser(email: string): Promise<SessionUser> {
  const u = await db.user.findUniqueOrThrow({
    where: { email },
    include: { partnerMembers: { include: { businessAccount: { select: { id: true, companyName: true, status: true, priceListId: true, paymentTermsDays: true } } } } },
  });
  const { passwordHash: _p, ...rest } = u;
  return rest;
}

export async function variantBySku(sku: string) {
  return db.productVariant.findUniqueOrThrow({ where: { sku } });
}

/** Új, üres kosár létrehozása tételekkel (a cookie-réteg megkerülésével). */
export async function cartWith(items: Array<{ sku: string; qty: number }>, opts: { userId?: string; coupon?: string } = {}) {
  const cart = await db.cart.create({ data: { token: `t-${Math.random().toString(36).slice(2)}`, userId: opts.userId, couponCode: opts.coupon } });
  for (const it of items) {
    const v = await variantBySku(it.sku);
    await db.cartItem.create({ data: { cartId: cart.id, variantId: v.id, quantity: it.qty } });
  }
  // ugyanaz a betöltés, mint a valódi kosárnál (értékesíthető készlet szűrővel)
  return db.cart.findUniqueOrThrow({ where: { id: cart.id }, include: cartInclude });
}

export const checkoutBase = {
  email: "teszt@demo.webshop.test",
  phone: "+36 30 000 0000",
  billing: { name: "Teszt Elek", postalCode: "8360", city: "Mintaváros", street: "Teszt utca 1." },
  shippingSame: true,
  acceptTerms: true as const,
};
