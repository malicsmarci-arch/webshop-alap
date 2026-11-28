import { log } from "./log";
import { ZodError } from "zod";
import { ForbiddenError, MfaRequiredError, UnauthorizedError } from "@/domain/auth/permissions";

export class UserError extends Error {
  readonly status: number = 400;
  constructor(message: string) {
    super(message);
    this.name = "UserError";
  }
}

export class NotFoundError extends Error {
  readonly status = 404;
  constructor(message = "Nem található.") {
    super(message);
    this.name = "NotFoundError";
  }
}

export type ActionResult<T = void> = { ok: true; data: T; message?: string } | { ok: false; error: string; fieldErrors?: Record<string, string> };

export function toErrorResult(err: unknown): { ok: false; error: string; fieldErrors?: Record<string, string> } {
  if (err instanceof ZodError) {
    const fieldErrors: Record<string, string> = {};
    for (const i of err.issues) fieldErrors[i.path.join(".")] = i.message;
    return { ok: false, error: "Kérjük, ellenőrizze a megadott adatokat.", fieldErrors };
  }
  if (err instanceof UserError || err instanceof NotFoundError || err instanceof ForbiddenError || err instanceof UnauthorizedError || err instanceof MfaRequiredError)
    return { ok: false, error: err.message };
  log.error("unexpected error", { error: err });
  return { ok: false, error: "Váratlan hiba történt. Kérjük, próbálja újra." };
}

export function statusOf(err: unknown): number {
  if (err instanceof ZodError) return 400;
  if (err && typeof err === "object" && "status" in err && typeof (err as { status: unknown }).status === "number") return (err as { status: number }).status;
  return 500;
}

/** Server Action / route wrapper: egységes hibakezelés, belső hibák szivárgása nélkül. */
export async function safe<T>(fn: () => Promise<T>, message?: string): Promise<ActionResult<T>> {
  try {
    return { ok: true, data: await fn(), message };
  } catch (e) {
    // Next redirect/notFound hibákat továbbengedjük
    if (e && typeof e === "object" && "digest" in e && String((e as { digest: unknown }).digest).startsWith("NEXT_")) throw e;
    return toErrorResult(e);
  }
}
