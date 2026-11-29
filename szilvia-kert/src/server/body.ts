import { UserError } from "./errors";

export class BodyTooLargeError extends UserError {
  override readonly status = 413;
  constructor(message = "A kérés túl nagy.") {
    super(message, "too_large");
  }
}

export class IncompleteBodyError extends UserError {
  constructor() {
    super("A feltöltés megszakadt. Kérjük, próbálja újra.", "incomplete");
  }
}

/**
 * A kérés törzsének beolvasása KEMÉNY bájtkorláttal.
 * A `Content-Length` fejléc nem megbízható (hiányozhat, hamisítható), a `req.formData()` / `req.text()`
 * pedig korlát nélkül a memóriába olvas. Itt adatfolyamként olvasunk, és a korlát átlépésekor azonnal megszakítjuk.
 */
/** Eddig olvassuk (eldobva) a túlméretes törzset, hogy a kliens rendes 413-as választ kapjon, ne megszakadt kapcsolatot. */
const DRAIN_LIMIT = 32 * 1024 * 1024;

export async function readBodyLimited(req: Request, maxBytes: number, tooLargeMessage?: string): Promise<Buffer> {
  const declared = Number(req.headers.get("content-length") ?? 0);
  const tooLargeDeclared = declared > maxBytes;
  if (!req.body) {
    if (tooLargeDeclared) throw new BodyTooLargeError(tooLargeMessage);
    return Buffer.alloc(0);
  }
  const reader = req.body.getReader();
  let chunks: Uint8Array[] = [];
  let total = 0;
  let overflow = tooLargeDeclared;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (!overflow && total > maxBytes) overflow = true;
    if (overflow) {
      // A korláton túl SEMMIT nem tárolunk: a már beolvasott részt is elengedjük, a maradékot eldobjuk.
      chunks = [];
      if (total > DRAIN_LIMIT) {
        await reader.cancel().catch(() => undefined);
        break;
      }
      continue;
    }
    chunks.push(value);
  }
  if (overflow) throw new BodyTooLargeError(tooLargeMessage);
  // Épségellenőrzés: ha a kliens megadta a méretet, pontosan annyinak kell megérkeznie. Csonka törzset nem
  // dolgozunk fel (megszakadt kapcsolat, hibás proxy) – a kliens egyértelmű, újrapróbálható hibát kap.
  if (declared && total !== declared) throw new IncompleteBodyError();
  return Buffer.concat(chunks, total);
}

/** Multipart űrlap értelmezése egy már (korláttal) beolvasott törzsből. */
export async function parseFormData(body: Buffer, contentType: string | null): Promise<FormData> {
  if (!contentType?.toLowerCase().startsWith("multipart/form-data")) throw new UserError("Hibás kérés.", "bad_request");
  try {
    return await new Response(new Uint8Array(body), { headers: { "content-type": contentType } }).formData();
  } catch {
    throw new UserError("Hibás kérés.", "bad_request");
  }
}
