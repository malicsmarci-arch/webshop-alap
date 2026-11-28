import { randomBytes } from "node:crypto";
import { BARION_GATEWAY_HOSTS, type ProviderEndpoint } from "../provider-endpoints";
import { ProviderError, providerFetch, providerTimeoutMs, readLimited } from "../http";
import type { CreatePaymentInput, CreatePaymentResult, PaymentEventStatus, PaymentProvider, WebhookEvent } from "./types";

/**
 * Barion Smart Gateway adapter (API v2: Payment/Start, Payment/GetPaymentState).
 *
 * Biztonság:
 * - A Barion visszahívása (callback) NEM aláírt: csak a fizetés azonosítóját hozza. Az állapotot
 *   ezért mindig szerveroldalon, a saját POSKey-jel kérdezzük le – a callback tartalmában nem bízunk.
 * - A lekérdezett összeget és pénznemet a könyvelés a rögzített fizetéshez hasonlítja.
 * - Az átirányítás csak a Barion fizetőoldalára mutathat (hamis szervernél: a hamis szerverre).
 * - A POSKey soha nem kerül naplóba vagy hibaüzenetbe (a GetPaymentState-nél az URL-ben utazik).
 */
export interface BarionConfig extends ProviderEndpoint {
  posKey: string;
  /** a bolt Barion-tárcájának e-mail címe (a pénz kedvezményezettje) */
  payee: string;
  /** abszolút alkalmazáscím a visszahívási URL-hez */
  appUrl: string;
  timeoutMs?: number;
}

const GUID = /^[0-9a-f]{8}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{12}$/i;
export const isBarionPaymentId = (s: string) => GUID.test(s);

/** Barion fizetési állapot → saját esemény. Ismeretlen vagy köztes állapot: PENDING (nincs változás). */
export function mapBarionStatus(status: string): PaymentEventStatus {
  switch (status) {
    case "Succeeded":
      return "SUCCEEDED";
    case "Failed":
      return "FAILED";
    case "Canceled":
    case "Expired":
      return "CANCELLED";
    default:
      // Prepared, Started, InProgress, Waiting, Reserved, Authorized, PartiallySucceeded (azonnali fizetésnél nem várt) …
      return "PENDING";
  }
}

/** A callback törzséből a fizetésazonosító (form-urlencoded `PaymentId`, vagy JSON). Érvénytelen → null. */
export function barionCallbackPaymentId(body: string, contentType: string | null): string | null {
  let id: unknown = null;
  if (contentType?.includes("application/json")) {
    try {
      const j = JSON.parse(body) as Record<string, unknown>;
      id = j.PaymentId ?? j.paymentId;
    } catch {
      return null;
    }
  } else {
    const p = new URLSearchParams(body);
    id = p.get("PaymentId") ?? p.get("paymentId");
  }
  return typeof id === "string" && isBarionPaymentId(id.trim()) ? id.trim() : null;
}

interface BarionError {
  ErrorCode?: string;
  Title?: string;
  Description?: string;
}

export class BarionPaymentProvider implements PaymentProvider {
  readonly key = "barion";
  constructor(private readonly cfg: BarionConfig) {
    if (!GUID.test(cfg.posKey)) throw new ProviderError("barion", "BARION_POS_KEY formátuma érvénytelen (GUID).");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cfg.payee)) throw new ProviderError("barion", "BARION_PAYEE érvénytelen e-mail cím.");
  }
  get isTestMode() {
    return this.cfg.mode !== "live";
  }
  private get timeout() {
    return this.cfg.timeoutMs ?? providerTimeoutMs(15_000);
  }

  private async json(res: Response): Promise<Record<string, unknown>> {
    const text = await readLimited("barion", res, 500_000);
    let data: Record<string, unknown>;
    try {
      data = JSON.parse(text) as Record<string, unknown>;
    } catch {
      throw new ProviderError("barion", `értelmezhetetlen válasz (HTTP ${res.status})`, { retryable: true, ambiguous: true, status: res.status });
    }
    const errors = (Array.isArray(data.Errors) ? data.Errors : []) as BarionError[];
    if (!res.ok || errors.length > 0) {
      const first = errors[0];
      const msg = first ? `${first.ErrorCode ?? "hiba"}: ${first.Title ?? first.Description ?? ""}`.slice(0, 300) : `HTTP ${res.status}`;
      throw new ProviderError("barion", msg, { retryable: res.status >= 500 || res.status === 429, ambiguous: res.status >= 500, status: res.status, code: first?.ErrorCode ?? null });
    }
    return data;
  }

  private gatewayAllowed(url: string): boolean {
    try {
      const u = new URL(url);
      if (this.cfg.mode === "fake") return u.origin === new URL(this.cfg.baseUrl).origin;
      return u.protocol === "https:" && BARION_GATEWAY_HOSTS[this.cfg.mode].includes(u.hostname);
    } catch {
      return false;
    }
  }

  async createPayment(input: CreatePaymentInput): Promise<CreatePaymentResult> {
    if (!Number.isInteger(input.amountGross) || input.amountGross <= 0) throw new ProviderError("barion", "érvénytelen összeg (HUF egész szám kell).");
    if (!/^https?:\/\//.test(input.returnUrl)) throw new ProviderError("barion", "a visszatérési URL-nek abszolútnak kell lennie.");
    // minden kísérlet egyedi kérésazonosítót kap (újrafizetésnél új Barion-fizetés indul)
    const requestId = `${input.orderNumber}-${randomBytes(4).toString("hex")}`;
    const body = {
      POSKey: this.cfg.posKey,
      PaymentType: "Immediate",
      GuestCheckOut: true,
      FundingSources: ["All"],
      PaymentRequestId: requestId,
      OrderNumber: input.orderNumber,
      PayerHint: input.customerEmail,
      RedirectUrl: input.returnUrl,
      CallbackUrl: `${this.cfg.appUrl.replace(/\/+$/, "")}/api/payments/webhook/barion`,
      Locale: "hu-HU",
      Currency: input.currency,
      Transactions: [
        {
          POSTransactionId: requestId,
          Payee: this.cfg.payee,
          Total: input.amountGross,
          Comment: `Rendelés ${input.orderNumber}`,
          Items: [{ Name: `Rendelés ${input.orderNumber}`, Description: "Webshop rendelés (tételek a számlán)", Quantity: 1, Unit: "db", UnitPrice: input.amountGross, ItemTotal: input.amountGross, SKU: input.orderNumber }],
        },
      ],
    };
    const res = await providerFetch("barion", `${this.cfg.baseUrl}/v2/Payment/Start`, { method: "POST", headers: { "content-type": "application/json", accept: "application/json" }, body: JSON.stringify(body) }, this.timeout);
    const data = await this.json(res);
    const paymentId = String(data.PaymentId ?? "");
    const gatewayUrl = String(data.GatewayUrl ?? "");
    if (!isBarionPaymentId(paymentId)) throw new ProviderError("barion", "a válaszban nincs érvényes PaymentId", { retryable: true });
    if (!this.gatewayAllowed(gatewayUrl)) throw new ProviderError("barion", "a fizetőoldal címe nem a Barion hivatalos oldala – átirányítás megtagadva");
    return { providerRef: paymentId, redirectUrl: gatewayUrl };
  }

  async fetchState(paymentId: string): Promise<WebhookEvent> {
    if (!isBarionPaymentId(paymentId)) throw new ProviderError("barion", "érvénytelen fizetésazonosító");
    const qs = new URLSearchParams({ POSKey: this.cfg.posKey, PaymentId: paymentId });
    const res = await providerFetch("barion", `${this.cfg.baseUrl}/v2/Payment/GetPaymentState?${qs}`, { method: "GET", headers: { accept: "application/json" } }, this.timeout);
    const data = await this.json(res);
    const gotId = String(data.PaymentId ?? "");
    if (gotId.replace(/-/g, "").toLowerCase() !== paymentId.replace(/-/g, "").toLowerCase()) throw new ProviderError("barion", "a lekérdezett fizetés azonosítója eltér", { retryable: true });
    const status = String(data.Status ?? "");
    const total = Number(data.Total);
    const currency = String(data.Currency ?? "");
    // csak a könyveléshez szükséges, személyes adatot nem tartalmazó mezőket őrizzük meg
    const raw = { provider: "barion", Status: status, Total: data.Total, Currency: currency, PaymentRequestId: data.PaymentRequestId, FundingSource: data.FundingSource, CompletedAt: data.CompletedAt };
    return { providerRef: paymentId, status: mapBarionStatus(status), reported: Number.isFinite(total) ? { amountGross: total, currency } : undefined, raw };
  }

  /** Callback: a törzs csak az azonosítót adja – az állapot szerveroldali lekérdezésből jön. */
  async parseWebhook(body: string): Promise<WebhookEvent> {
    const id = barionCallbackPaymentId(body, body.trim().startsWith("{") ? "application/json" : "application/x-www-form-urlencoded");
    if (!id) throw new ProviderError("barion", "a visszahívásban nincs érvényes PaymentId");
    return this.fetchState(id);
  }
}
