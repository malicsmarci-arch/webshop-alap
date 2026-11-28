import "server-only";
import type { Prisma } from "@prisma/client";
import { db } from "../../db";
import { NotFoundError } from "../../errors";
import { paged, PAGE_SIZE } from "./util";

/**
 * Lakossági ügyfelek – CSAK OLVASÁS, adattakarékosan: a listában név, e-mail,
 * rendelésszám és -érték; a részletező a rendelés-/tervezési/kivitelezési
 * előzményeket mutatja. Jelszó-hash, munkamenet, feltöltött fotó, cím itt nem jelenik meg.
 */
export async function listCustomers(f: { q?: string; page?: number }) {
  const page = f.page ?? 1;
  const q = f.q?.trim();
  const where: Prisma.UserWhereInput = {
    kind: "CUSTOMER",
    ...(q ? { OR: [{ name: { contains: q, mode: "insensitive" } }, { email: { contains: q, mode: "insensitive" } }] } : {}),
  };
  const [users, total] = await Promise.all([
    db.user.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: { id: true, name: true, email: true, isActive: true, isDemo: true, marketingOptIn: true, createdAt: true, lastLoginAt: true, _count: { select: { orders: true } } },
    }),
    db.user.count({ where }),
  ]);
  const sums = users.length
    ? await db.order.groupBy({ by: ["userId"], where: { userId: { in: users.map((u) => u.id) }, status: { notIn: ["CANCELLED", "REFUNDED"] } }, _sum: { totalGross: true } })
    : [];
  const rows = users.map((u) => ({ ...u, totalGross: sums.find((s) => s.userId === u.id)?._sum.totalGross ?? 0 }));
  return paged(rows, total, page);
}

export async function getCustomer(id: string) {
  const u = await db.user.findFirst({
    where: { id, kind: "CUSTOMER" },
    select: {
      id: true, name: true, email: true, phone: true, isActive: true, isDemo: true, marketingOptIn: true, createdAt: true, lastLoginAt: true,
      orders: { orderBy: { placedAt: "desc" }, select: { id: true, number: true, status: true, totalGross: true, placedAt: true, isTest: true } },
      returnRequests: { orderBy: { createdAt: "desc" }, select: { id: true, number: true, type: true, status: true } },
    },
  });
  if (!u) throw new NotFoundError("Az ügyfél nem található.");
  return u;
}
