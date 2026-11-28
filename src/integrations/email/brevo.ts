import type { ProviderEndpoint } from "../provider-endpoints";
import { ProviderError, providerFetch, providerTimeoutMs, readLimited } from "../http";

/**
 * Brevo tranzakciós e-mail adapter (`POST /v3/smtp/email`, `api-key` fejléc).
 *
 * - Nem éles módban (hamis szerver, fejlesztés) minden üzenet `X-Sib-Sandbox: drop` fejlécet kap:
 *   a Brevo ellenőrzi, de NEM kézbesíti – valódi címzetthez így nem mehet ki levél.
 * - Az `IdempotencyKey` fejléc megakadályozza, hogy egy újrapróbált (pl. időtúllépés után ismételt)
 *   küldés második levelet eredményezzen.
 * - Az API-kulcs soha nem kerül naplóba vagy hibaüzenetbe.
 */
export interface BrevoConfig extends ProviderEndpoint {
  apiKey: string;
  sender: { name: string; email: string };
  replyTo?: string;
  timeoutMs?: number;
}

export interface BrevoSendInput {
  to: string;
  subject: string;
  html: string;
  text?: string;
  tag: string;
  idempotencyKey?: string;
}

/** „Név <cim@domain>” vagy „cim@domain” → feladó. */
export function parseSender(raw: string): { name: string; email: string } | null {
  const m = /^\s*(?:"?([^"<]*?)"?\s*<([^<>\s]+@[^<>\s]+\.[^<>\s]+)>|([^<>\s]+@[^<>\s]+\.[^<>\s]+))\s*$/.exec(raw);
  if (!m) return null;
  const email = (m[2] ?? m[3]).trim();
  return { name: (m[1] ?? "").trim() || email, email };
}

export class BrevoEmailClient {
  constructor(private readonly cfg: BrevoConfig) {
    if (cfg.apiKey.length < 20) throw new ProviderError("brevo", "BREVO_API_KEY érvénytelen (túl rövid).");
  }
  get isLive() {
    return this.cfg.mode === "live";
  }

  async send(input: BrevoSendInput): Promise<{ messageId: string | null }> {
    const headers: Record<string, string> = {};
    if (!this.isLive) headers["X-Sib-Sandbox"] = "drop";
    if (input.idempotencyKey) headers.IdempotencyKey = input.idempotencyKey.slice(0, 200);
    const body = {
      sender: this.cfg.sender,
      to: [{ email: input.to }],
      ...(this.cfg.replyTo ? { replyTo: { email: this.cfg.replyTo } } : {}),
      subject: input.subject,
      htmlContent: input.html,
      ...(input.text ? { textContent: input.text } : {}),
      tags: [input.tag],
      headers,
    };
    const res = await providerFetch(
      "brevo",
      `${this.cfg.baseUrl}/smtp/email`,
      { method: "POST", headers: { "api-key": this.cfg.apiKey, "content-type": "application/json", accept: "application/json" }, body: JSON.stringify(body) },
      this.cfg.timeoutMs ?? providerTimeoutMs(15_000),
    );
    const text = await readLimited("brevo", res, 200_000);
    if (res.status === 201 || res.status === 200 || res.status === 202) {
      let messageId: string | null = null;
      try {
        const j = JSON.parse(text) as { messageId?: string; messageIds?: string[] };
        messageId = j.messageId ?? j.messageIds?.[0] ?? null;
      } catch {
        /* a küldés sikeres; az azonosító hiánya nem hiba */
      }
      return { messageId };
    }
    let code: string | null = null;
    try {
      code = (JSON.parse(text) as { code?: string }).code ?? null;
    } catch {
      /* nem JSON */
    }
    throw new ProviderError("brevo", `küldés elutasítva (HTTP ${res.status}${code ? `, ${code}` : ""})`, { retryable: res.status >= 500 || res.status === 429, ambiguous: res.status >= 500, status: res.status, code });
  }
}
