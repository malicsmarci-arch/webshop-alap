/**
 * Kimenő szolgáltatói HTTP-hívás időkorláttal és egységes hibával.
 *
 * - `retryable`: érdemes-e újrapróbálni (az outbox amúgy is újrapróbál – ez a naplónak szól).
 * - `ambiguous`: a kérés elmehetett, de a kimenet ismeretlen (időtúllépés, hálózati hiba, 5xx,
 *   értelmezhetetlen válasz). Számlázásnál ez azt jelenti: a számla akár el is készülhetett –
 *   a következő kísérlet előtt ellenőrizni kell.
 * - A hibaüzenet SOHA nem tartalmaz titkot: URL-ből csak a host és az útvonal kerül bele.
 */
export class ProviderError extends Error {
  readonly retryable: boolean;
  readonly ambiguous: boolean;
  readonly status: number | null;
  readonly code: string | null;
  constructor(readonly provider: string, message: string, opts: { retryable?: boolean; ambiguous?: boolean; status?: number | null; code?: string | null } = {}) {
    super(`${provider}: ${message}`);
    this.name = "ProviderError";
    this.retryable = opts.retryable ?? false;
    this.ambiguous = opts.ambiguous ?? false;
    this.status = opts.status ?? null;
    this.code = opts.code ?? null;
  }
}

export const safeTarget = (url: string) => {
  try {
    const u = new URL(url);
    return `${u.host}${u.pathname}`;
  } catch {
    return "(érvénytelen URL)";
  }
};

export function providerTimeoutMs(fallback: number): number {
  const v = Number(process.env.PROVIDER_TIMEOUT_MS);
  return Number.isFinite(v) && v >= 100 && v <= 120_000 ? v : fallback;
}

/** Hálózati hiba / időtúllépés → ambiguous ProviderError. A válasz státuszát a hívó értékeli. */
export async function providerFetch(provider: string, url: string, init: RequestInit, timeoutMs: number): Promise<Response> {
  try {
    return await fetch(url, { ...init, redirect: "manual", signal: AbortSignal.timeout(timeoutMs) });
  } catch (e) {
    const timeout = e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError");
    throw new ProviderError(provider, `${timeout ? `időtúllépés (${timeoutMs} ms)` : "hálózati hiba"} – ${safeTarget(url)}`, { retryable: true, ambiguous: true });
  }
}

/** Korlátos szövegolvasás (hibás/rosszindulatú válasz ne töltse fel a memóriát). */
export async function readLimited(provider: string, res: Response, maxBytes = 2_000_000): Promise<string> {
  const buf = await res.arrayBuffer().catch(() => {
    throw new ProviderError(provider, "a válasz nem olvasható", { retryable: true, ambiguous: true, status: res.status });
  });
  if (buf.byteLength > maxBytes) throw new ProviderError(provider, `túl nagy válasz (${buf.byteLength} bájt)`, { retryable: true, ambiguous: true, status: res.status });
  return new TextDecoder("utf-8").decode(buf);
}
