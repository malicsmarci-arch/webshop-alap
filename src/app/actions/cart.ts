"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/server/auth/session";
import { safe, toErrorResult, type ActionResult } from "@/server/errors";
import { addItem, ensureCart, getCart, priceCart, setCoupon, updateItem } from "@/server/services/cart";
import { placeOrder } from "@/server/services/checkout";
import { shippingOptions } from "@/server/services/shipping";
import { trackServer } from "@/server/services/analytics";
import type { ShippingOption } from "@/domain/shipping/shipping";

export async function addToCartAction(input: { variantId: string; quantity: number; configurationId?: string | null }): Promise<ActionResult<{ count: number }>> {
  return safe(async () => {
    await addItem(input);
    const cart = await getCart();
    revalidatePath("/", "layout");
    const user = await getCurrentUser();
    await trackServer("add_to_cart", { variantId: input.variantId, quantity: input.quantity, fromConfigurator: !!input.configurationId }, user?.id);
    return { count: cart?.items.reduce((s, i) => s + i.quantity, 0) ?? 0 };
  }, "Kosárba téve.");
}

export async function updateCartItemAction(itemId: string, quantity: number): Promise<ActionResult> {
  return safe(async () => {
    await updateItem(itemId, quantity);
    revalidatePath("/", "layout");
  });
}

export async function applyCouponAction(_: unknown, form: FormData): Promise<ActionResult> {
  return safe(async () => {
    const code = String(form.get("code") ?? "");
    await setCoupon(form.get("remove") ? null : code);
    revalidatePath("/kosar");
    revalidatePath("/penztar");
  });
}

export async function shippingPreviewAction(postalCode: string): Promise<ActionResult<{ options: ShippingOption[] }>> {
  return safe(async () => {
    const [cart, user] = await Promise.all([getCart(), getCurrentUser()]);
    const priced = await priceCart(cart, user);
    const options = await shippingOptions(priced.shippingItems, postalCode || null, priced.totals.itemsNet - priced.totals.discountNet);
    return { options };
  });
}

export async function placeOrderAction(payload: unknown): Promise<ActionResult> {
  let url: string;
  try {
    await ensureCart();
    const [cart, user] = await Promise.all([getCart(), getCurrentUser()]);
    const res = await placeOrder(cart, user, payload);
    url = res.redirectUrl;
  } catch (e) {
    return toErrorResult(e);
  }
  revalidatePath("/", "layout");
  redirect(url);
}
