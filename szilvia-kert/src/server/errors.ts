/** Olyan hiba, amelynek üzenete a látogatónak megmutatható. */
export class UserError extends Error {
  readonly status: number = 400;
  constructor(message: string, readonly code?: string) {
    super(message);
  }
}
export function publicError(e: unknown): { error: string; code?: string; status: number } {
  if (e instanceof UserError) return { error: e.message, code: e.code, status: e.status };
  return { error: "Váratlan hiba történt. Kérjük, próbálja újra.", status: 500 };
}
