import "server-only";
import type { Permission } from "@/domain/auth/permissions";
import { requireStaff } from "../../auth/guards";
import type { SessionUser } from "../../auth/session";
import { safe, type ActionResult } from "../../errors";

/**
 * Admin Server Action keret: 1. jogosultság (requireStaff) MINDIG első,
 * 2. a törzs (validálás + szolgáltatás, ami maga is auditál), 3. egységes hibakezelés.
 */
export async function staffAction<T>(perm: Permission, fn: (user: SessionUser) => Promise<T>, message?: string): Promise<ActionResult<T>> {
  return safe(async () => {
    const user = await requireStaff(perm);
    return fn(user);
  }, message);
}
