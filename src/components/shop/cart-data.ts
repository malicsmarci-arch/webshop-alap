import type { priceCart } from "@/server/services/cart";
import type { CartLineView } from "./cart-view";

const UNIT: Record<string, string> = { PIECE: "db", PACK: "csomag", SET: "szett" };

export function toCartLines(priced: Awaited<ReturnType<typeof priceCart>>): CartLineView[] {
  return priced.items.map((i) => ({
    id: i.id,
    productName: i.productName,
    productSlug: i.productSlug,
    variantName: i.variantName,
    sku: i.sku,
    quantity: i.quantity,
    colorHex: i.colorHex,
    imageSrc: i.imageSrc,
    unitNet: i.line.unitPriceNet,
    listNet: i.line.listPriceNet,
    lineNet: i.line.lineNet - i.line.discountNet,
    discountNet: i.line.discountNet,
    vatRate: i.line.vatRate,
    available: i.available,
    leadTimeDays: i.leadTimeDays,
    isAvailable: i.isAvailable,
    unitLabel: UNIT[i.sellUnit] ?? "db",
    rule: i.line.rule,
  }));
}
