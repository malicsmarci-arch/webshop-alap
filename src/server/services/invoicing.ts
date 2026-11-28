import "server-only";
import { Prisma } from "@prisma/client";
import { invoiceLinesForOrder } from "@/domain/invoicing/lines";
import { getInvoicingProvider } from "@/integrations/invoicing";
import { ProviderError } from "@/integrations/http";
import { db } from "../db";
import { NotFoundError } from "../errors";

export const invoiceIssueKey = (orderId: string) => `invoice:${orderId}`;
export const INVOICE_UNCERTAIN_EVENT = "invoice_uncertain";
const PAYMENT_METHOD_LABEL: Record<string, string> = { mock_card: "Bankkártya", bank_transfer: "Átutalás", cash_on_pickup: "Készpénz" };

/**
 * A rendelés számlájának kiállítása – idempotens.
 * - Ha már van számla, azt adja vissza (nem hív szolgáltatót).
 * - A számlasorok a rendeléssel egyező végösszeget adnak (kedvezmény + szállítás), különben nem állít ki.
 * - Az `issueKey` egyedi index rendelésenként legfeljebb egy számlát enged az adatbázisban is;
 *   a szolgáltató ugyanazt az idempotencia-kulcsot kapja (valódi adapterben kötelező átadni).
 */
export async function issueOrderInvoice(orderId: string): Promise<{ invoice: { id: string; number: string; isTest: boolean }; created: boolean }> {
  const order = await db.order.findUnique({ where: { id: orderId }, include: { items: { orderBy: { id: "asc" } }, invoices: true, payments: true } });
  if (!order) throw new NotFoundError("A rendelés nem található.");
  const existing = order.invoices.find((i) => i.kind === "invoice");
  if (existing) return { invoice: existing, created: false };

  const method = await db.shippingMethod.findUnique({ where: { code: order.shippingMethodCode }, select: { name: true } });
  const { lines, totals } = invoiceLinesForOrder({ ...order, shippingLabel: method?.name });
  const key = invoiceIssueKey(order.id);
  const addr = (order.billingAddress ?? {}) as { company?: string; postalCode?: string; city?: string; street?: string; country?: string };
  const paidAt = order.payments.find((p) => p.status === "SUCCEEDED")?.updatedAt ?? null;
  // egy korábbi kísérlet kimenete bizonytalan volt → a szolgáltatónál a számla már létezhet
  const mayExist = (await db.orderEvent.count({ where: { orderId: order.id, type: INVOICE_UNCERTAIN_EVENT } })) > 0;
  const provider = getInvoicingProvider();
  let inv: Awaited<ReturnType<typeof provider.issue>>;
  try {
    inv = await provider.issue({
      idempotencyKey: key,
      orderNumber: order.number,
      buyerName: addr.company?.trim() || order.customerName,
      buyerTaxNumber: order.taxNumber,
      buyerEmail: order.email,
      buyerAddress: { postalCode: addr.postalCode ?? "", city: addr.city ?? "", street: addr.street ?? "", country: addr.country ?? null },
      paymentMethodLabel: PAYMENT_METHOD_LABEL[order.paymentMethod] ?? "Egyéb",
      paid: order.payments.some((p) => p.status === "SUCCEEDED"),
      paidAt,
      mayExist,
      lines,
      totals,
    });
  } catch (e) {
    if (e instanceof ProviderError && e.ambiguous)
      await db.orderEvent.create({ data: { orderId: order.id, type: INVOICE_UNCERTAIN_EVENT, message: `Számlakiállítás kimenete bizonytalan (${provider.key}): ${e.message.slice(0, 300)} – a következő kísérlet előbb a meglévő számlát keresi.` } });
    throw e;
  }
  if (inv.grossTotal != null && inv.grossTotal !== totals.gross)
    await db.orderEvent.create({ data: { orderId: order.id, type: "note", message: `FIGYELEM: a(z) ${inv.number} számla bruttó végösszege (${inv.grossTotal} Ft) eltér a rendelésétől (${totals.gross} Ft) – ellenőrizze, szükség esetén sztornózza.` } });
  try {
    const created = await db.invoiceReference.create({
      data: { orderId: order.id, provider: inv.provider, externalId: inv.externalId, number: inv.number, kind: "invoice", issueKey: key, totalGross: inv.grossTotal ?? totals.gross, isTest: inv.isTest },
    });
    if (inv.reusedExisting) await db.orderEvent.create({ data: { orderId: order.id, type: "note", message: `A(z) ${inv.number} számla már létezett a szolgáltatónál (rendelésszám alapján) – újat nem állítottunk ki.` } });
    return { invoice: created, created: true };
  } catch (e) {
    // párhuzamos kiállítás: a másik feldolgozó már rögzítette – azt adjuk vissza
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      const other = await db.invoiceReference.findUniqueOrThrow({ where: { issueKey: key } });
      return { invoice: other, created: false };
    }
    throw e;
  }
}
