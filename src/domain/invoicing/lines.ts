import { pct } from "../pricing/pricing";

/** A szállítási díj ÁFA-kulcsa – egyezik a `calculateTotals` és a `setShippingQuote` kulcsával. */
export const SHIPPING_VAT_RATE = 27;

export interface InvoiceLine {
  name: string;
  quantity: number;
  /** Kedvezmény előtti nettó egységár (tájékoztató; a számla összegét a `netAmount` adja). */
  unitPriceNet: number;
  /** A sorra jutó kedvezmény (nettó). */
  discountNet: number;
  /** A sor nettó összege kedvezmény után – ez a számla alapja. */
  netAmount: number;
  vatRate: number;
  vatAmount: number;
  grossAmount: number;
  kind: "item" | "shipping";
}

export interface InvoiceTotals {
  net: number;
  vat: number;
  gross: number;
}

export interface InvoiceOrderSnapshot {
  number: string;
  itemsNet: number;
  discountNet: number;
  shippingNet: number | null;
  vatAmount: number;
  totalGross: number | null;
  shippingLabel?: string;
  items: Array<{ name: string; quantity: number; unitPriceNet: number; lineNet: number; vatRate: number }>;
}

export class InvoiceMismatchError extends Error {
  constructor(readonly orderNumber: string, readonly expected: InvoiceTotals, readonly actual: InvoiceTotals) {
    super(`A(z) ${orderNumber} számlája nem egyezne a rendeléssel (rendelés bruttó ${expected.gross}, számla bruttó ${actual.gross}).`);
    this.name = "InvoiceMismatchError";
  }
}

/**
 * A rendelés számlasorai: tételek kedvezmény után + szállítási díj. Ugyanazzal a tételenkénti
 * kerekítéssel számol, mint a pénztár, ezért a számla végösszege a rendelésével egyezik.
 * Ha mégsem (régi vagy kézzel módosított rendelés), kivételt dob: hibás számla nem készülhet.
 */
export function invoiceLinesForOrder(order: InvoiceOrderSnapshot): { lines: InvoiceLine[]; totals: InvoiceTotals } {
  if (order.totalGross === null || order.shippingNet === null) throw new Error(`A(z) ${order.number} végösszege még nem végleges – számla nem állítható ki.`);
  const lines: InvoiceLine[] = order.items.map((i) => {
    const vatAmount = pct(i.lineNet, i.vatRate);
    return {
      kind: "item",
      name: i.name,
      quantity: i.quantity,
      unitPriceNet: i.unitPriceNet,
      discountNet: Math.max(0, i.unitPriceNet * i.quantity - i.lineNet),
      netAmount: i.lineNet,
      vatRate: i.vatRate,
      vatAmount,
      grossAmount: i.lineNet + vatAmount,
    };
  });
  if (order.shippingNet > 0) {
    const vatAmount = pct(order.shippingNet, SHIPPING_VAT_RATE);
    lines.push({
      kind: "shipping",
      name: order.shippingLabel ? `Szállítás – ${order.shippingLabel}` : "Szállítási díj",
      quantity: 1,
      unitPriceNet: order.shippingNet,
      discountNet: 0,
      netAmount: order.shippingNet,
      vatRate: SHIPPING_VAT_RATE,
      vatAmount,
      grossAmount: order.shippingNet + vatAmount,
    });
  }
  const actual = {
    net: lines.reduce((s, l) => s + l.netAmount, 0),
    vat: lines.reduce((s, l) => s + l.vatAmount, 0),
    gross: lines.reduce((s, l) => s + l.grossAmount, 0),
  };
  const expected = { net: order.itemsNet - order.discountNet + order.shippingNet, vat: order.vatAmount, gross: order.totalGross };
  if (actual.net !== expected.net || actual.vat !== expected.vat || actual.gross !== expected.gross) throw new InvoiceMismatchError(order.number, expected, actual);
  return { lines, totals: actual };
}
