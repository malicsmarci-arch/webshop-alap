import "server-only";
import type { OutboxJob, Prisma } from "@prisma/client";
import { sendTemplated } from "@/integrations/email";
import { db, type Tx } from "../db";
import { log } from "../log";
import { issueOrderInvoice } from "./invoicing";

/**
 * Tranzakciós outbox a fizetés utáni mellékhatásokhoz (számla, e-mail).
 *
 * - A feladat a fizetés könyvelésével **ugyanabban a tranzakcióban** jön létre (`enqueueJobs`),
 *   így nincs „fizetett, de soha nem számlázott” állapot.
 * - A végrehajtás commit után történik; egy feladatot egyszerre csak egy feldolgozó futtathat
 *   (feltételes `UPDATE` + `lockedUntil`), hiba esetén exponenciális várakozással újrapróbálja,
 *   a keret kimerülése után `DEAD` – az admin felületről újraindítható.
 * - A kezelők idempotensek (a számla `issueKey`-jel egyedi), ezért egy elakadt, majd lejárt
 *   zárolású feladat újrafuttatása sem állít ki második számlát.
 */

export const OUTBOX_MAX_ATTEMPTS = 8;
const LOCK_MS = 2 * 60_000;
const backoffMs = (attempt: number) => Math.min(30_000 * 2 ** Math.max(0, attempt - 1), 6 * 3600_000);

export type OutboxKind = "order.invoice" | "order.payment_email";
export interface NewJob {
  kind: OutboxKind;
  orderId: string;
  payload?: Prisma.InputJsonValue;
}

export const jobKey = (j: { kind: string; orderId: string }) => `${j.kind}:${j.orderId}`;

export async function enqueueJobs(tx: Tx, jobs: NewJob[]) {
  await tx.outboxJob.createMany({ data: jobs.map((j) => ({ key: jobKey(j), kind: j.kind, orderId: j.orderId, payload: j.payload })), skipDuplicates: true });
}

const handlers: Record<OutboxKind, (job: OutboxJob) => Promise<void>> = {
  "order.invoice": async (job) => {
    await issueOrderInvoice(job.orderId!);
  },
  "order.payment_email": async (job) => {
    const order = await db.order.findUniqueOrThrow({ where: { id: job.orderId! }, include: { invoices: true, payments: { where: { status: "SUCCEEDED" }, take: 1 } } });
    const test = order.isTest || (order.payments[0]?.isTest ?? true);
    const invoice = order.invoices.find((i) => i.kind === "invoice");
    if (!invoice) {
      const invJob = await db.outboxJob.findUnique({ where: { key: jobKey({ kind: "order.invoice", orderId: order.id }) } });
      if (invJob && invJob.status !== "DEAD") throw new Error("A számla még nem készült el – az e-mail később megy ki.");
    }
    await sendTemplated(
      order.email,
      "payment_success",
      `Sikeres fizetés: ${order.number}`,
      [
        test ? "A (teszt) fizetés sikeresen megtörtént. Hamarosan megkezdjük a rendelés előkészítését." : "A fizetés sikeresen megtörtént. Hamarosan megkezdjük a rendelés előkészítését.",
        invoice ? `Számla${invoice.isTest ? " (TESZT)" : ""}: ${invoice.number}` : "A számlát külön küldjük el.",
      ],
      { relatedType: "order", relatedId: order.id, idempotencyKey: job.key },
    );
  },
};

/** Egy feladat lefoglalása: csak az esedékes PENDING, vagy a lejárt zárolású RUNNING foglalható. */
async function claim(id: string): Promise<OutboxJob | null> {
  const now = new Date();
  const res = await db.outboxJob.updateMany({
    where: { id, OR: [{ status: "PENDING", runAfter: { lte: now } }, { status: "RUNNING", lockedUntil: { lt: now } }] },
    data: { status: "RUNNING", lockedUntil: new Date(now.getTime() + LOCK_MS), attempts: { increment: 1 } },
  });
  return res.count === 1 ? db.outboxJob.findUnique({ where: { id } }) : null;
}

/** Egy feladat futtatása. Igaz, ha sikeresen lefutott (vagy már kész volt). */
export async function runJob(id: string): Promise<boolean> {
  const job = await claim(id);
  if (!job) return (await db.outboxJob.findUnique({ where: { id }, select: { status: true } }))?.status === "DONE";
  const handler = handlers[job.kind as OutboxKind];
  try {
    if (!handler) throw new Error(`Ismeretlen outbox-feladat: ${job.kind}`);
    await handler(job);
    await db.outboxJob.updateMany({ where: { id, status: "RUNNING" }, data: { status: "DONE", doneAt: new Date(), lockedUntil: null, lastError: null } });
    return true;
  } catch (e) {
    const message = (e instanceof Error ? e.message : String(e)).slice(0, 500);
    const dead = job.attempts >= OUTBOX_MAX_ATTEMPTS;
    await db.outboxJob.updateMany({
      where: { id, status: "RUNNING" },
      data: { status: dead ? "DEAD" : "PENDING", lastError: message, lockedUntil: null, runAfter: new Date(Date.now() + backoffMs(job.attempts)) },
    });
    log[dead ? "error" : "warn"]("outbox job failed", { job: job.key, attempt: job.attempts, dead, error: message });
    return false;
  }
}

/**
 * A rendelés esedékes feladatai sorrendben (előbb számla, aztán e-mail). Hiba esetén megáll:
 * a későbbi feladat a korábbira épül. Kivételt nem dob – a fizetés könyvelése ettől független.
 */
export async function runOrderJobs(orderId: string): Promise<{ done: number; pending: number }> {
  const jobs = await db.outboxJob.findMany({ where: { orderId, status: { in: ["PENDING", "RUNNING"] } }, orderBy: [{ createdAt: "asc" }, { id: "asc" }] });
  let done = 0;
  for (const j of jobs) {
    let ok = false;
    try {
      ok = await runJob(j.id);
    } catch (e) {
      log.error("outbox runner error", { job: j.key, error: e });
    }
    if (!ok) break;
    done++;
  }
  return { done, pending: jobs.length - done };
}

/** Minden esedékes feladat feldolgozása (ütemezett futtatáshoz: `pnpm outbox:run`). */
export async function runDueJobs(limit = 50) {
  const now = new Date();
  const due = await db.outboxJob.findMany({
    where: { OR: [{ status: "PENDING", runAfter: { lte: now } }, { status: "RUNNING", lockedUntil: { lt: now } }] },
    orderBy: { runAfter: "asc" },
    take: limit,
    select: { orderId: true },
  });
  const orderIds = [...new Set(due.map((d) => d.orderId).filter((x): x is string => !!x))];
  let done = 0;
  for (const id of orderIds) done += (await runOrderJobs(id)).done;
  return { orders: orderIds.length, done };
}

/** Admin: elakadt (DEAD) feladatok újraindítása, majd azonnali futtatás. */
export async function retryOrderJobs(orderId: string) {
  await db.outboxJob.updateMany({ where: { orderId, status: "DEAD" }, data: { status: "PENDING", attempts: 0, runAfter: new Date() } });
  await db.outboxJob.updateMany({ where: { orderId, status: "PENDING" }, data: { runAfter: new Date() } });
  return runOrderJobs(orderId);
}

/** Állapot a futtató naplójához és riasztáshoz: esedékes, várakozó és elakadt (DEAD) feladatok. */
export async function outboxHealth(now = new Date()) {
  const [due, waiting, dead, oldest] = await Promise.all([
    db.outboxJob.count({ where: { OR: [{ status: "PENDING", runAfter: { lte: now } }, { status: "RUNNING", lockedUntil: { lt: now } }] } }),
    db.outboxJob.count({ where: { status: "PENDING", runAfter: { gt: now } } }),
    db.outboxJob.count({ where: { status: "DEAD" } }),
    db.outboxJob.findFirst({ where: { status: { in: ["PENDING", "RUNNING"] } }, orderBy: { createdAt: "asc" }, select: { createdAt: true } }),
  ]);
  return { due, waiting, dead, oldestOpenMinutes: oldest ? Math.round((now.getTime() - oldest.createdAt.getTime()) / 60_000) : 0 };
}
