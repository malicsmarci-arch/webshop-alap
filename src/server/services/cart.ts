import "server-only";
import { SELLABLE_INVENTORY } from "./inventory";
import { cookies } from "next/headers";
import { z } from "zod";
import { calculateTotals, type CouponInput } from "@/domain/pricing/pricing";
import type { ShippingItem } from "@/domain/shipping/shipping";
import { getCurrentUser, newToken, type SessionUser } from "../auth/session";
import { partnerContextOf } from "../auth/guards";
import { db } from "../db";
import { storageKey } from "@/config/brand";
import { NotFoundError, UserError } from "../errors";
import { availableStock } from "./catalog";
import { pricingContextFor } from "./pricing-context";

export const CART_COOKIE = storageKey("cart");
const MAX_QTY = 500;

export const cartInclude = {
  items: {
    orderBy: { createdAt: "asc" as const },
    include: {
      variant: { include: { inventory: SELLABLE_INVENTORY, volumeTiers: true, product: { include: { images: { orderBy: { sortOrder: "asc" as const }, take: 1 } } } } },
    },
  },
};

async function findCart(token: string | undefined, user: SessionUser | null) {
  if (token) {
    const c = await db.cart.findUnique({ where: { token }, include: cartInclude });
    if (c && (!c.userId || c.userId === user?.id)) return c;
  }
  if (user) return db.cart.findFirst({ where: { userId: user.id }, orderBy: { updatedAt: "desc" }, include: cartInclude });
  return null;
}

/** Csak olvasás (Server Componentből is hívható – cookie-t nem ír). */
export async function getCart() {
  const jar = await cookies();
  const user = await getCurrentUser();
  return findCart(jar.get(CART_COOKIE)?.value, user);
}

/** Kosár létrehozása / megkeresése írási műveletekhez (Server Action / Route Handler). */
export async function ensureCart() {
  const jar = await cookies();
  const user = await getCurrentUser();
  const existing = await findCart(jar.get(CART_COOKIE)?.value, user);
  const pc = partnerContextOf(user);
  if (existing) {
    if (user && !existing.userId) await db.cart.update({ where: { id: existing.id }, data: { userId: user.id, businessAccountId: pc?.businessAccountId ?? null } });
    if (jar.get(CART_COOKIE)?.value !== existing.token) setCartCookie(jar, existing.token);
    return existing;
  }
  const token = newToken(24);
  const cart = await db.cart.create({ data: { token, userId: user?.id, businessAccountId: pc?.businessAccountId ?? null }, include: cartInclude });
  setCartCookie(jar, token);
  return cart;
}

function setCartCookie(jar: Awaited<ReturnType<typeof cookies>>, token: string) {
  jar.set(CART_COOKIE, token, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 60 * 60 * 24 * 60 });
}

export const addItemSchema = z.object({
  variantId: z.string().min(1),
  quantity: z.coerce.number().int().min(1).max(MAX_QTY),
});

export async function addItem(input: z.infer<typeof addItemSchema>) {
  const data = addItemSchema.parse(input);
  const variant = await db.productVariant.findUnique({ where: { id: data.variantId }, include: { product: true } });
  if (!variant || variant.product.status !== "ACTIVE") throw new NotFoundError("A termék nem található.");
  if (!variant.isAvailable) throw new UserError("Ez a változat jelenleg nem rendelhető.");
  const cart = await ensureCart();
  const same = cart.items.find((i) => i.variantId === data.variantId);
  if (same) {
    const q = Math.min(MAX_QTY, same.quantity + data.quantity);
    await db.cartItem.update({ where: { id: same.id }, data: { quantity: q } });
  } else {
    await db.cartItem.create({ data: { cartId: cart.id, variantId: data.variantId, quantity: data.quantity } });
  }
  await db.cart.update({ where: { id: cart.id }, data: { updatedAt: new Date() } });
  return cart.id;
}

export async function updateItem(itemId: string, quantity: number) {
  const cart = await ensureCart();
  const item = cart.items.find((i) => i.id === itemId);
  if (!item) throw new NotFoundError("A tétel nincs a kosárban.");
  if (!Number.isInteger(quantity) || quantity < 0 || quantity > MAX_QTY) throw new UserError("Érvénytelen mennyiség.");
  if (quantity === 0) await db.cartItem.delete({ where: { id: itemId } });
  else await db.cartItem.update({ where: { id: itemId }, data: { quantity } });
}

export async function setCoupon(code: string | null) {
  const cart = await ensureCart();
  const normalized = code?.trim().toUpperCase() || null;
  if (normalized) {
    const c = await db.coupon.findUnique({ where: { code: normalized } });
    if (!c) throw new UserError("Ismeretlen kuponkód.");
  }
  await db.cart.update({ where: { id: cart.id }, data: { couponCode: normalized } });
}

export async function loadCoupon(code: string | null | undefined, userId?: string | null): Promise<CouponInput | null> {
  if (!code) return null;
  const c = await db.coupon.findUnique({ where: { code } });
  if (!c) return null;
  const userUsedCount = userId ? await db.couponRedemption.count({ where: { couponId: c.id, userId } }) : 0;
  return { ...c, userUsedCount };
}

export type CartRecord = NonNullable<Awaited<ReturnType<typeof getCart>>>;

/** Kosár árazása (kiszolgáló oldalon, mindig friss árakkal – a kliens árát sosem fogadjuk el). */
export async function priceCart(cart: CartRecord | null, user: SessionUser | null, shippingNet: number | null = null) {
  const ctx = await pricingContextFor(user);
  const items = cart?.items ?? [];
  const coupon = await loadCoupon(cart?.couponCode, user?.id);
  const totals = calculateTotals({
    lines: items.map((i) => ({
      variantId: i.variantId,
      categoryId: i.variant.product.categoryId,
      quantity: i.quantity,
      listPriceNet: i.variant.priceNet,
      vatRate: i.variant.product.vatRate,
      volumeTiers: i.variant.volumeTiers.map((t) => ({ minQty: t.minQty, discountPct: t.discountPct, audience: t.audience as "ALL" | "B2B" })),
    })),
    ctx,
    coupon,
    shippingNet,
  });
  // csomagméret eladási egységenként: a termék szabad jellemzőiből (lengthMm/widthMm/thicknessMm), ennek hiányában kis doboz
  const dim = (p: { attributes: unknown }, k: string, d: number) => {
    const v = Number((p.attributes as Record<string, unknown> | null)?.[k]);
    return Number.isFinite(v) && v > 0 ? v : d;
  };
  const shippingItems: ShippingItem[] = items.map((i) => ({
    variantId: i.variantId,
    quantity: i.quantity, // eladási egység (darab / csomag / szett) – a tömeg és a méret is erre vonatkozik
    lengthMm: dim(i.variant.product, "lengthMm", 200),
    widthMm: dim(i.variant.product, "widthMm", 150),
    thicknessMm: dim(i.variant.product, "thicknessMm", 60),
    weightGrams: i.variant.product.weightGrams ?? 200,
    fragile: i.variant.product.fragile,
  }));
  const view = items.map((i, idx) => ({
    id: i.id,
    variantId: i.variantId,
    quantity: i.quantity,
    productName: i.variant.product.name,
    productSlug: i.variant.product.slug,
    variantName: i.variant.name,
    sku: i.variant.sku,
    colorHex: i.variant.colorHex,
    imageSrc: i.variant.product.images[0]?.src ?? null,
    isDemo: i.variant.product.isDemo,
    sellUnit: i.variant.product.sellUnit,
    unitsPerPack: i.variant.product.unitsPerPack,
    available: availableStock(i.variant),
    leadTimeDays: i.variant.leadTimeDays,
    isAvailable: i.variant.isAvailable,
    line: totals.lines[idx],
  }));
  return { ctx, totals, items: view, shippingItems, couponCode: cart?.couponCode ?? null };
}
