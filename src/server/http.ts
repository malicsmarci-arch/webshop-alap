import "server-only";
import { UserError } from "./errors";

/** JSON-kéréstörzs beolvasása méretkorláttal (túl nagy, gyűjtemény-alapú DoS ellen; a validálás ELŐTT). */
export async function readJsonLimited(req: Request, maxBytes = 64 * 1024): Promise<unknown> {
  const declared = Number(req.headers.get("content-length") ?? 0);
  if (declared > maxBytes) throw Object.assign(new UserError("A kérés túl nagy."), { status: 413 });
  const text = await req.text();
  if (Buffer.byteLength(text) > maxBytes) throw Object.assign(new UserError("A kérés túl nagy."), { status: 413 });
  try {
    return JSON.parse(text);
  } catch {
    throw new UserError("Érvénytelen JSON.");
  }
}
