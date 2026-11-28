import "server-only";
import type { PaymentStatus } from "@prisma/client";
import { getPaymentProvider } from "@/integrations/payment";
import type { WebhookEvent } from "@/integrations/payment/types";
import { formatHuf } from "@/domain/pricing/pricing";
import { db } from "../db";
import { UserError } from "../errors";
import { log } from "../log";
import { trackServer } from "./analytics";
import { enqueueJobs, runDueJobs, runOrderJobs } from "./outbox";

/**
 * Fizetési visszajelzések könyvelése (webes kérésből és az ütemezett futtatóból is hívható –
 * ezért nem függ a webes munkamenettől / sütiktől).
 */
type PaymentOutcome = "SUCCEEDED" | "FAILED" | "CANCELLED";
type Reported = WebhookEvent["reported"];
/**
 * Megengedett fizetési állapotváltások. A SUCCEEDED (és a REFUNDED) végállapot: egy késve vagy
 * rossz sorrendben érkező FAILED/CANCELLED nem írhatja vissza. Sikertelen kísérlet után
 * beérkező SUCCEEDED-et viszont el kell fogadni (a pénz megérkezett).
 */
const PAYMENT_FROM: Record<PaymentOutcome, PaymentStatus[]> = {
  SUCCEEDED: ["PENDING", "AUTHORIZED", "FAILED", "CANCELLED"],
  FAILED: ["PENDING", "AUTHORIZED"],
  CANCELLED: ["PENDING", "AUTHORIZED"],
};

/**
 * Fizetési visszajelzés feldolgozása – idempotens és párhuzamos kézbesítésre is biztonságos.
 * - Az állapotváltás feltételes UPDATE egy tranzakcióban: két egyidejű webhook közül csak az egyik
 *   „nyer”; csak ő állítja a rendelést PAID-re és hozza létre a számla/e-mail outbox-feladatot.
 * - A számla és az e-mail commit után fut; ha elbukik, a feladat megmarad és újrapróbálható
 *   (a webhook újrakézbesítése, `pnpm outbox:run` vagy az admin felület is pótolja).
 */
export async function handlePaymentEvent(providerRef: string, status: PaymentOutcome | "PENDING", raw: unknown, reported?: Reported) {
  if (status === "PENDING") {
    // a szolgáltatónál még folyamatban: nincs állapotváltás, nincs mellékhatás
    const p = await db.payment.findUnique({ where: { providerRef }, include: { order: true } });
    if (!p) throw new UserError("Ismeretlen fizetési azonosító.");
    return { order: p.order, changed: false };
  }
  const r = await db.$transaction(async (tx) => {
    const payment = await tx.payment.findUnique({ where: { providerRef } });
    if (!payment) throw new UserError("Ismeretlen fizetési azonosító.");
    const moved = await tx.payment.updateMany({ where: { id: payment.id, status: { in: PAYMENT_FROM[status] } }, data: { status, rawResponse: raw as never } });
    if (moved.count === 0) return { orderId: payment.orderId, changed: false, paid: false };
    const testTag = payment.isTest ? " (TESZT)" : "";

    if (status !== "SUCCEEDED") {
      await tx.orderEvent.create({ data: { orderId: payment.orderId, type: "payment", message: `Fizetés ${status === "FAILED" ? "sikertelen" : "megszakítva"}${testTag}` } });
      return { orderId: payment.orderId, changed: true, paid: false };
    }
    const order = await tx.order.findUniqueOrThrow({ where: { id: payment.orderId } });
    // a szolgáltató által jelentett összeg/pénznem is egyezzen a rögzített fizetéssel
    if (reported && (reported.amountGross !== payment.amountGross || reported.currency !== payment.currency)) {
      await tx.orderEvent.create({ data: { orderId: order.id, type: "payment", message: `A szolgáltató ${formatHuf(reported.amountGross)} (${reported.currency}) összegű sikeres fizetést jelzett, a rögzített ${formatHuf(payment.amountGross)} helyett – kézi egyeztetés szükséges.` } });
      return { orderId: order.id, changed: true, paid: false };
    }
    if (order.totalGross !== payment.amountGross) {
      await tx.orderEvent.create({ data: { orderId: order.id, type: "payment", message: `Fizetés beérkezett (${formatHuf(payment.amountGross)}), de eltér a rendelés végösszegétől (${formatHuf(order.totalGross)}) – kézi egyeztetés szükséges.` } });
      return { orderId: order.id, changed: true, paid: false };
    }
    const paid = await tx.order.updateMany({ where: { id: order.id, status: "PENDING_PAYMENT" }, data: { status: "PAID" } });
    if (paid.count === 0) {
      await tx.orderEvent.create({ data: { orderId: order.id, type: "payment", message: `Fizetés beérkezett (${formatHuf(payment.amountGross)}), de a rendelés állapota ${order.status} – kézi egyeztetés szükséges.` } });
      return { orderId: order.id, changed: true, paid: false };
    }
    await tx.orderEvent.create({ data: { orderId: order.id, type: "payment", message: `Sikeres${testTag} fizetés: ${formatHuf(payment.amountGross)}` } });
    await enqueueJobs(tx, [
      { kind: "order.invoice", orderId: order.id },
      { kind: "order.payment_email", orderId: order.id },
    ]);
    return { orderId: order.id, changed: true, paid: true };
  });

  // Commit után: mellékhatások. Az esetleg korábban elbukott feladatokat is pótolja (újrakézbesítés).
  await runOrderJobs(r.orderId);
  await runDueJobs(5); // más rendelések lejárt várakozású feladatai is (amíg nincs ütemezett futtató)
  const order = await db.order.findUniqueOrThrow({ where: { id: r.orderId } });
  if (r.paid) await trackServer("purchase", { order: order.number, value: order.totalGross, currency: "HUF" }, order.userId);
  return { order, changed: r.changed };
}

/**
 * Egy fizetés állapotának lekérdezése a szolgáltatótól és könyvelése (Barion-visszahívás, visszatérés
 * a fizetőoldalról, elmaradt visszahívás pótlása). Csak a jelenleg beállított szolgáltató saját,
 * még nyitott fizetésére hív ki – ismeretlen azonosítóra nincs kimenő hívás.
 */
export async function syncPaymentState(providerRef: string) {
  const provider = getPaymentProvider();
  const payment = await db.payment.findUnique({ where: { providerRef } });
  if (!payment || payment.provider !== provider.key || !provider.fetchState) return { synced: false as const, reason: "unknown" as const };
  if (payment.status !== "PENDING" && payment.status !== "AUTHORIZED") return { synced: false as const, reason: "final" as const };
  const ev = await provider.fetchState(providerRef);
  const r = await handlePaymentEvent(ev.providerRef, ev.status, ev.raw, ev.reported);
  return { synced: true as const, status: ev.status, changed: r.changed, orderNumber: r.order.number };
}

/**
 * Elmaradt visszahívások pótlása (az ütemezett futtató hívja): a 5 percnél régebbi, 48 óránál
 * fiatalabb, még nyitott fizetések állapotának lekérdezése. Hiba esetén a többivel folytatja.
 */
export async function reconcilePendingPayments(opts: { limit?: number; now?: Date } = {}) {
  const provider = getPaymentProvider();
  if (!provider.fetchState) return { checked: 0, changed: 0, failed: 0 };
  const now = opts.now ?? new Date();
  const open = await db.payment.findMany({
    where: { provider: provider.key, status: { in: ["PENDING", "AUTHORIZED"] }, providerRef: { not: null }, createdAt: { lt: new Date(now.getTime() - 5 * 60_000), gt: new Date(now.getTime() - 48 * 3600_000) } },
    orderBy: { createdAt: "asc" },
    take: opts.limit ?? 50,
    select: { providerRef: true },
  });
  let changed = 0;
  let failed = 0;
  for (const p of open) {
    try {
      const r = await syncPaymentState(p.providerRef!);
      if (r.synced && r.changed) changed++;
    } catch (e) {
      failed++;
      log.warn("payment reconcile failed", { error: e instanceof Error ? e.message : String(e) });
    }
  }
  return { checked: open.length, changed, failed };
}
