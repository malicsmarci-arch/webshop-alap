import "server-only";
import type { StockMovementType } from "@prisma/client";
import { UserError } from "../errors";
import { db, type Tx } from "../db";

export async function defaultLocationId(tx: Tx | typeof db = db): Promise<string> {
  const loc = await tx.stockLocation.findFirst({ where: { isDefault: true } });
  if (!loc) throw new Error("Nincs alapértelmezett raktárhely");
  return loc.id;
}

async function item(tx: Tx, variantId: string, locationId: string) {
  return tx.inventoryItem.upsert({ where: { variantId_locationId: { variantId, locationId } }, create: { variantId, locationId }, update: {} });
}

/** Foglalás: atomikus feltételes frissítéssel (nem foglalható több, mint ami elérhető). */
export async function reserve(tx: Tx, variantId: string, qty: number, reference: string): Promise<number> {
  const locationId = await defaultLocationId(tx);
  await item(tx, variantId, locationId);
  const updated = await tx.$executeRaw`
    UPDATE "InventoryItem" SET "reserved" = "reserved" + ${qty}, "updatedAt" = now()
    WHERE "variantId" = ${variantId} AND "locationId" = ${locationId} AND "onHand" - "reserved" >= ${qty}`;
  if (updated === 0) return 0;
  await tx.stockMovement.create({ data: { variantId, locationId, type: "RESERVATION", quantity: qty, reference } });
  return qty;
}

/**
 * Utánrendelhető tételhez: annyit foglal, amennyi a foglalás pillanatában ténylegesen szabad
 * (sorzárral, a tranzakción belül), és visszaadja a foglalt mennyiséget (0…qty).
 */
export async function reserveUpTo(tx: Tx, variantId: string, qty: number, reference: string): Promise<number> {
  if (qty <= 0) return 0;
  const locationId = await defaultLocationId(tx);
  await item(tx, variantId, locationId);
  const [row] = await tx.$queryRaw<Array<{ free: number }>>`
    SELECT GREATEST("onHand" - "reserved", 0)::int AS "free" FROM "InventoryItem"
    WHERE "variantId" = ${variantId} AND "locationId" = ${locationId} FOR UPDATE`;
  const take = Math.min(qty, row?.free ?? 0);
  if (take === 0) return 0;
  return reserve(tx, variantId, take, reference);
}

export async function release(tx: Tx, variantId: string, qty: number, reference: string) {
  if (qty <= 0) return;
  const locationId = await defaultLocationId(tx);
  await tx.inventoryItem.update({ where: { variantId_locationId: { variantId, locationId } }, data: { reserved: { decrement: qty } } });
  await tx.stockMovement.create({ data: { variantId, locationId, type: "RELEASE", quantity: -qty, reference } });
}

/** Kiadás foglalásból (szállításkor). */
export async function consumeReserved(tx: Tx, variantId: string, qty: number, reference: string) {
  if (qty <= 0) return;
  const locationId = await defaultLocationId(tx);
  await tx.inventoryItem.update({ where: { variantId_locationId: { variantId, locationId } }, data: { reserved: { decrement: qty }, onHand: { decrement: qty } } });
  await tx.stockMovement.create({ data: { variantId, locationId, type: "SALE", quantity: -qty, reference } });
}

export async function moveStock(
  tx: Tx,
  args: { variantId: string; qty: number; type: Extract<StockMovementType, "RECEIPT" | "ADJUSTMENT" | "RETURN" | "SCRAP">; reference?: string; note?: string; unitCostNet?: number; actorId?: string },
) {
  const locationId = await defaultLocationId(tx);
  const inv = await item(tx, args.variantId, locationId);
  const delta = args.type === "RECEIPT" || args.type === "RETURN" ? Math.abs(args.qty) : args.type === "ADJUSTMENT" ? args.qty : -Math.abs(args.qty);
  if (inv.onHand + delta < inv.reserved) throw new UserError("A művelet után a készlet a foglalások alá csökkenne.");
  await tx.inventoryItem.update({ where: { id: inv.id }, data: { onHand: { increment: delta } } });
  await tx.stockMovement.create({ data: { variantId: args.variantId, locationId, type: args.type, quantity: delta, reference: args.reference, note: args.note, unitCostNet: args.unitCostNet, createdById: args.actorId } });
}

/**
 * Az értékesíthető készlet a foglalással azonos raktárhely (alapértelmezett) készlete.
 * A vásárlói felület ezzel a szűrővel tölti a készletet, így a kijelzett „elérhető” mennyiség
 * pontosan az, amit a `reserve` lefoglalni enged.
 */
export const SELLABLE_INVENTORY = { where: { location: { isDefault: true } } } as const;

export async function stockOf(variantId: string): Promise<{ onHand: number; reserved: number; available: number }> {
  const items = await db.inventoryItem.findMany({ where: { variantId, ...SELLABLE_INVENTORY.where } });
  const onHand = items.reduce((s, i) => s + i.onHand, 0);
  const reserved = items.reduce((s, i) => s + i.reserved, 0);
  return { onHand, reserved, available: onHand - reserved };
}
