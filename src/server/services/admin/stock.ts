import "server-only";
import type { Prisma } from "@prisma/client";
import { isLowStock } from "@/domain/reporting/metrics";
import { db } from "../../db";
import { audit } from "../../audit";
import { NotFoundError, UserError } from "../../errors";
import { defaultLocationId, moveStock } from "../inventory";
import { assertStaffPerm } from "./ops-guard";

export interface StockFilter {
  q?: string;
  /** "alacsony" | "nincs" | "van" */
  level?: string;
}

export async function listStock(f: StockFilter = {}) {
  const where: Prisma.ProductVariantWhereInput = { product: { status: { not: "ARCHIVED" } } };
  if (f.q) {
    const q = f.q.trim().slice(0, 80);
    where.OR = [{ sku: { contains: q, mode: "insensitive" } }, { name: { contains: q, mode: "insensitive" } }, { product: { name: { contains: q, mode: "insensitive" } } }];
  }
  const variants = await db.productVariant.findMany({
    where,
    orderBy: [{ product: { sortOrder: "asc" } }, { sortOrder: "asc" }],
    select: {
      id: true, sku: true, name: true, isAvailable: true, leadTimeDays: true, isDemo: true,
      product: { select: { id: true, name: true, category: { select: { name: true } } } },
      inventory: { select: { onHand: true, reserved: true, reorderPoint: true } },
    },
  });
  const rows = variants.map((v) => {
    const onHand = v.inventory.reduce((s, i) => s + i.onHand, 0);
    const reserved = v.inventory.reduce((s, i) => s + i.reserved, 0);
    const rps = v.inventory.map((i) => i.reorderPoint).filter((x): x is number => x !== null);
    const reorderPoint = rps.length ? rps.reduce((a, b) => a + b, 0) : null;
    return { ...v, onHand, reserved, available: onHand - reserved, reorderPoint, low: isLowStock({ onHand, reserved, reorderPoint }) };
  });
  if (f.level === "alacsony") return rows.filter((r) => r.low);
  if (f.level === "nincs") return rows.filter((r) => r.available <= 0);
  if (f.level === "van") return rows.filter((r) => r.available > 0);
  return rows;
}

export async function getVariantStock(variantId: string) {
  const v = await db.productVariant.findUnique({
    where: { id: variantId },
    include: {
      product: { select: { id: true, name: true, category: { select: { name: true } } } },
      inventory: { include: { location: true } },
    },
  });
  if (!v) return null;
  const movements = await db.stockMovement.findMany({ where: { variantId }, orderBy: { createdAt: "desc" }, take: 150 });
  const actorIds = [...new Set(movements.map((m) => m.createdById).filter((x): x is string => !!x))];
  const actors = actorIds.length ? await db.user.findMany({ where: { id: { in: actorIds } }, select: { id: true, name: true } }) : [];
  const onHand = v.inventory.reduce((s, i) => s + i.onHand, 0);
  const reserved = v.inventory.reduce((s, i) => s + i.reserved, 0);
  return { variant: v, movements, actorName: Object.fromEntries(actors.map((a) => [a.id, a.name])) as Record<string, string>, onHand, reserved, available: onHand - reserved };
}

export type ManualMovementType = "ADJUSTMENT" | "SCRAP" | "RETURN";

export const MANUAL_MOVEMENT_LABEL: Record<ManualMovementType, string> = {
  ADJUSTMENT: "Leltári korrekció (±)",
  SCRAP: "Selejtezés (−)",
  RETURN: "Visszáru készletre (+)",
};

/**
 * Kézi készletmozgás (leltár-korrekció, selejt, visszáru). Indoklás kötelező; a
 * készlet sosem csökkenhet a foglalások alá (ezt a moveStock garantálja).
 */
export async function adjustStock(actorId: string, args: { variantId: string; type: ManualMovementType; qty: number; reason: string; unitCostNet?: number | null }) {
  await assertStaffPerm(actorId, "inventory:write");
  const reason = args.reason.trim();
  if (reason.length < 3) throw new UserError("Az indoklás megadása kötelező (legalább 3 karakter).");
  if (!Number.isInteger(args.qty) || args.qty === 0) throw new UserError("A mennyiség nem nulla egész szám kell legyen.");
  if (args.type !== "ADJUSTMENT" && args.qty < 0) throw new UserError("Selejtnél és visszárunál pozitív mennyiséget adjon meg.");
  const v = await db.productVariant.findUnique({ where: { id: args.variantId }, select: { id: true, sku: true } });
  if (!v) throw new NotFoundError("A változat nem található.");
  return db.$transaction(async (tx) => {
    const locationId = await defaultLocationId(tx);
    const inv = await tx.inventoryItem.findUnique({ where: { variantId_locationId: { variantId: v.id, locationId } } });
    const before = { onHand: inv?.onHand ?? 0, reserved: inv?.reserved ?? 0 };
    await moveStock(tx, { variantId: v.id, qty: args.qty, type: args.type, reference: `MANUAL:${args.type}`, note: reason, unitCostNet: args.unitCostNet ?? undefined, actorId });
    const afterInv = await tx.inventoryItem.findUniqueOrThrow({ where: { variantId_locationId: { variantId: v.id, locationId } } });
    const after = { onHand: afterInv.onHand, reserved: afterInv.reserved };
    await audit({ actorId, action: `inventory.${args.type.toLowerCase()}`, entityType: "ProductVariant", entityId: v.id, before: { ...before, sku: v.sku }, after: { ...after, qty: args.qty, reason } }, tx);
    return after;
  });
}

export async function setReorderPoint(actorId: string, variantId: string, reorderPoint: number | null) {
  await assertStaffPerm(actorId, "inventory:write");
  await db.$transaction(async (tx) => {
    const locationId = await defaultLocationId(tx);
    const before = await tx.inventoryItem.findUnique({ where: { variantId_locationId: { variantId, locationId } } });
    await tx.inventoryItem.upsert({ where: { variantId_locationId: { variantId, locationId } }, create: { variantId, locationId, reorderPoint }, update: { reorderPoint } });
    await audit({ actorId, action: "inventory.reorder_point", entityType: "ProductVariant", entityId: variantId, before: { reorderPoint: before?.reorderPoint ?? null }, after: { reorderPoint } }, tx);
  });
}

/* ------------------------------------------------------------------ maradékok */

export async function variantOptions() {
  return db.productVariant.findMany({ orderBy: [{ product: { sortOrder: "asc" } }, { sortOrder: "asc" }], select: { id: true, sku: true, name: true, product: { select: { name: true } } } });
}
