import { assertMockAllowed } from "@/config/runtime";
import type { InvoiceLine, InvoiceTotals } from "@/domain/invoicing/lines";
import { requireProviderSecret, resolveEndpoint } from "../provider-endpoints";
import { SzamlazzhuInvoicingProvider } from "./szamlazzhu";
/**
 * Számlázási interfész. Adapterek: `mock` (TESZT- sorszám, valódi számla nem keletkezik) és
 * `szamlazzhu` (Számla Agent; hamis szerverrel tesztelve, élesre csak jóváhagyás után).
 */
export interface InvoiceInput {
  /** Idempotencia-kulcs: ugyanazzal a kulccsal a szolgáltató nem állíthat ki második számlát. */
  idempotencyKey: string;
  orderNumber: string;
  buyerName: string;
  buyerTaxNumber?: string | null;
  buyerEmail?: string | null;
  buyerAddress: { postalCode: string; city: string; street: string; country?: string | null };
  /** a számlán megjelenő fizetési mód (pl. „Bankkártya”, „Átutalás”, „Készpénz”) */
  paymentMethodLabel: string;
  paid: boolean;
  /** a teljesítés (fizetés) napja */
  paidAt?: Date | null;
  /** Egy korábbi kísérlet kimenete bizonytalan volt: a számla akár már létezhet a szolgáltatónál. */
  mayExist?: boolean;
  /** Tételek kedvezmény után + szállítási sor – az `invoiceLinesForOrder` adja. */
  lines: InvoiceLine[];
  /** Ellenőrző végösszeg: egyezik a rendelés nettó/ÁFA/bruttó összegével. */
  totals: InvoiceTotals;
}
export interface InvoiceResult {
  provider: string;
  externalId: string;
  number: string;
  isTest: boolean;
  /** a szolgáltató által visszaadott bruttó végösszeg (ha ismert) */
  grossTotal?: number | null;
  /** a számla már korábban elkészült (rendelésszám alapján megtalálva) */
  reusedExisting?: boolean;
}
export interface InvoicingProvider {
  readonly key: string;
  issue(input: InvoiceInput): Promise<InvoiceResult>;
}

export class MockInvoicingProvider implements InvoicingProvider {
  readonly key = "mock";
  async issue(input: InvoiceInput): Promise<InvoiceResult> {
    const gross = input.lines.reduce((sum, l) => sum + l.grossAmount, 0);
    if (gross !== input.totals.gross) throw new Error("Mock számlázó: a sorok összege eltér a végösszegtől.");
    return { provider: this.key, externalId: `mock-${input.orderNumber}`, number: `TESZT-${input.orderNumber}`, isTest: true };
  }
}

export function getInvoicingProvider(): InvoicingProvider {
  const key = process.env.INVOICING_PROVIDER || "mock";
  if (key === "mock") {
    assertMockAllowed("számlázás");
    return new MockInvoicingProvider();
  }
  if (key === "szamlazzhu") {
    const ep = resolveEndpoint("szamlazzhu");
    return new SzamlazzhuInvoicingProvider({ ...ep, agentKey: requireProviderSecret("szamlazzhu", "SZAMLAZZ_AGENT_KEY"), prefix: process.env.SZAMLAZZ_INVOICE_PREFIX?.trim() || undefined,
      eInvoice: process.env.SZAMLAZZ_E_INVOICE !== "false",
      // a lekérdezés „nincs ilyen számla” hibakódjai – a Számlázz.hu teszt-fiókos próbáján rögzítendő; üresen biztonságos (bizonytalan = nem állít ki újat)
      notFoundCodes: (process.env.SZAMLAZZ_NOT_FOUND_CODES ?? "").split(",").map((c) => c.trim()).filter(Boolean),
    });
  }
  throw new Error(`A(z) "${key}" számlázó nincs integrálva (mock | szamlazzhu).`);
}
