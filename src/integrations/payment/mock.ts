import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import type { CreatePaymentInput, CreatePaymentResult, PaymentProvider, WebhookEvent } from "./types";

/**
 * Mock fizetés: valódi pénzmozgás NINCS. A "fizetési oldal" a saját
 * /fizetes/teszt/[ref] oldalunk, ahol sikeres/sikertelen eredmény szimulálható.
 * A visszajelzés HMAC-aláírt webhookként érkezik – ugyanúgy, mint egy valódi
 * szolgáltatónál, így a feldolgozó logika élesben is változatlan marad.
 */
export function mockSignature(body: string): string {
  const secret = process.env.PAYMENT_WEBHOOK_SECRET;
  if (!secret) throw new Error("PAYMENT_WEBHOOK_SECRET nincs beállítva");
  return createHmac("sha256", secret).update(body).digest("hex");
}

export class MockPaymentProvider implements PaymentProvider {
  readonly key = "mock";
  readonly isTestMode = true;

  async createPayment(input: CreatePaymentInput): Promise<CreatePaymentResult> {
    const providerRef = `MOCK-${input.orderNumber}-${randomBytes(4).toString("hex")}`;
    return { providerRef, redirectUrl: `/fizetes/teszt/${encodeURIComponent(providerRef)}` };
  }

  async parseWebhook(body: string, signature: string | null): Promise<WebhookEvent> {
    if (!signature) throw new Error("Hiányzó aláírás");
    const expected = Buffer.from(mockSignature(body), "hex");
    const got = Buffer.from(signature, "hex");
    if (expected.length !== got.length || !timingSafeEqual(expected, got)) throw new Error("Érvénytelen aláírás");
    const data = JSON.parse(body) as { providerRef: string; status: WebhookEvent["status"] };
    if (!["SUCCEEDED", "FAILED", "CANCELLED"].includes(data.status)) throw new Error("Ismeretlen státusz");
    return { providerRef: data.providerRef, status: data.status, raw: data };
  }
}
