/**
 * Fizetési szolgáltató interfész. Adapterek: `mock` (fejlesztés, staging) és `barion`
 * (hamis szerverrel tesztelve; élesre csak jóváhagyás után – lásd provider-endpoints.ts).
 */
export interface CreatePaymentInput {
  orderId: string;
  orderNumber: string;
  amountGross: number;
  currency: "HUF";
  customerEmail: string;
  /** Abszolút URL, ahová a vevő a fizetés után visszatér (a rendelés oldala, hozzáférési tokennel). */
  returnUrl: string;
}

export interface CreatePaymentResult {
  providerRef: string;
  redirectUrl: string;
}

/** PENDING: a szolgáltatónál még folyamatban – nincs teendő (a végleges állapot később jön). */
export type PaymentEventStatus = "SUCCEEDED" | "FAILED" | "CANCELLED" | "PENDING";

export interface WebhookEvent {
  providerRef: string;
  status: PaymentEventStatus;
  /** A szolgáltató által jelentett összeg és pénznem – a könyvelés ezt a rögzítetthez hasonlítja. */
  reported?: { amountGross: number; currency: string };
  raw: unknown;
}

export interface PaymentProvider {
  readonly key: string;
  readonly isTestMode: boolean;
  createPayment(input: CreatePaymentInput): Promise<CreatePaymentResult>;
  /** aláírás-ellenőrzött (vagy szerveroldali lekérdezéssel igazolt) visszajelzés feldolgozása */
  parseWebhook(body: string, signature: string | null): Promise<WebhookEvent>;
  /** A fizetés aktuális állapota a szolgáltatótól (visszatéréskor és az elmaradt visszajelzések pótlására). */
  fetchState?(providerRef: string): Promise<WebhookEvent>;
}
