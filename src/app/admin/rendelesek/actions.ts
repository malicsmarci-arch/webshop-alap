"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { ORDER_TRANSITIONS, type OrderStatus } from "@/domain/orders/status";
import { requireStaff } from "@/server/auth/guards";
import { safe, UserError, type ActionResult } from "@/server/errors";
import { changeOrderStatus, setShippingQuote } from "@/server/services/orders";
import { requiredInt } from "@/server/services/admin/util";
import { issueMockInvoice, retryOrderSideEffects, updateInternalNote, updateShipment } from "@/server/services/admin/orders";

const STATUSES = Object.keys(ORDER_TRANSITIONS) as [OrderStatus, ...OrderStatus[]];
const id = z.string().min(1);
const note = z.string().trim().max(500).optional();

const refresh = (orderId: string) => {
  revalidatePath("/admin/rendelesek");
  revalidatePath(`/admin/rendelesek/${orderId}`);
};

export async function changeStatusAction(_: unknown, form: FormData): Promise<ActionResult> {
  return safe(async () => {
    const user = await requireStaff("orders:write");
    const d = z.object({ orderId: id, to: z.enum(STATUSES, { errorMap: () => ({ message: "Válasszon új állapotot." }) }), note }).parse(Object.fromEntries(form));
    await changeOrderStatus(d.orderId, d.to, user.id, d.note || undefined); // naplóz (audit + OrderEvent) és értesít (dev-outbox)
    refresh(d.orderId);
  }, "Az állapot módosult. Az ügyfélértesítés a demó postafiókba került.");
}

export async function shippingQuoteAction(_: unknown, form: FormData): Promise<ActionResult> {
  return safe(async () => {
    const user = await requireStaff("orders:write");
    const d = z.object({ orderId: id, shippingNet: requiredInt(0, 5_000_000, "Adjon meg összeget (egész forint)."), note }).parse(Object.fromEntries(form));
    await setShippingQuote(d.orderId, d.shippingNet, user.id, d.note || undefined);
    refresh(d.orderId);
  }, "Fuvardíj rögzítve, a rendelés fizethetővé vált. Az ajánlat a demó postafiókba került.");
}

export async function internalNoteAction(_: unknown, form: FormData): Promise<ActionResult> {
  return safe(async () => {
    const user = await requireStaff("orders:write");
    const d = z.object({ orderId: id, internalNote: z.string().max(2000, "Legfeljebb 2000 karakter.").default("") }).parse(Object.fromEntries(form));
    await updateInternalNote(d.orderId, d.internalNote, user.id);
    refresh(d.orderId);
  }, "Belső megjegyzés mentve.");
}

export async function issueInvoiceAction(_: unknown, form: FormData): Promise<ActionResult> {
  return safe(async () => {
    const user = await requireStaff("orders:write");
    const d = z.object({ orderId: id }).parse(Object.fromEntries(form));
    await issueMockInvoice(d.orderId, user.id);
    refresh(d.orderId);
  }, "Mock (TESZT) számla kiállítva – valódi számla nem keletkezett.");
}

export async function retryOutboxAction(_: unknown, form: FormData): Promise<ActionResult> {
  return safe(async () => {
    const user = await requireStaff("orders:write");
    const d = z.object({ orderId: id }).parse(Object.fromEntries(form));
    const r = await retryOrderSideEffects(d.orderId, user.id);
    refresh(d.orderId);
    if (r.pending > 0) throw new UserError("A feladat újra elbukott – a részletek a rendelésnél láthatók.");
  }, "A függő feladatok lefutottak.");
}

export async function updateShipmentAction(_: unknown, form: FormData): Promise<ActionResult> {
  return safe(async () => {
    const user = await requireStaff("orders:write");
    const d = z.object({ shipmentId: id, status: z.string().min(1), trackingCode: z.string().trim().max(80).optional() }).parse(Object.fromEntries(form));
    const orderId = await updateShipment(d.shipmentId, { status: d.status, trackingCode: d.trackingCode }, user.id);
    refresh(orderId);
  }, "Szállítmány frissítve.");
}
