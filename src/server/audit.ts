import "server-only";
import { db, type Tx } from "./db";

export async function audit(
  entry: { actorId?: string | null; action: string; entityType: string; entityId?: string | null; before?: unknown; after?: unknown },
  tx: Tx | typeof db = db,
): Promise<void> {
  await tx.auditLog.create({
    data: {
      actorId: entry.actorId ?? null,
      action: entry.action,
      entityType: entry.entityType,
      entityId: entry.entityId ?? null,
      before: (entry.before ?? undefined) as never,
      after: (entry.after ?? undefined) as never,
    },
  });
}
