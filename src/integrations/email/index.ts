import "server-only";
import { db } from "@/server/db";
import { BRAND } from "@/config/brand";
import { assertMockAllowed } from "@/config/runtime";
import { requireProviderSecret, resolveEndpoint } from "../provider-endpoints";
import { BrevoEmailClient, parseSender } from "./brevo";

/**
 * E-mail szolgáltató interfész. Fejlesztésben a "dev-outbox" fut: az üzenetet
 * az OutboundEmail táblába írja (admin > Demó postafiók), KI NEM KÜLDI.
 * Valós ügyfeleknek automatikus levél nem mehet ki.
 */
export interface EmailMessage {
  to: string;
  subject: string;
  template: string;
  html: string;
  text?: string;
  relatedType?: string;
  relatedId?: string;
  /** azonos kulccsal a szolgáltató nem küld második levelet (újrapróbált küldésnél) */
  idempotencyKey?: string;
}

export interface EmailProvider {
  readonly key: string;
  send(msg: EmailMessage): Promise<{ id: string; status: "captured" | "sent" }>;
}

class DevOutboxProvider implements EmailProvider {
  readonly key = "dev-outbox";
  async send(msg: EmailMessage) {
    const rec = await db.outboundEmail.create({
      data: { to: msg.to, subject: `[DEMÓ] ${BRAND.name} – ${msg.subject}`, html: msg.html, text: msg.text, template: msg.template, provider: this.key, status: "captured", relatedType: msg.relatedType, relatedId: msg.relatedId },
    });
    return { id: rec.id, status: "captured" as const };
  }
}

/** Brevo: a levél a szolgáltatón keresztül megy ki (nem éles módban „drop” sandboxszal), és naplózzuk. */
class BrevoProvider implements EmailProvider {
  readonly key = "brevo";
  constructor(private readonly client: BrevoEmailClient) {}
  async send(msg: EmailMessage) {
    const subject = this.client.isLive ? `${BRAND.name} – ${msg.subject}` : `[TESZT] ${BRAND.name} – ${msg.subject}`;
    const { messageId } = await this.client.send({ to: msg.to, subject, html: msg.html, text: msg.text, tag: msg.template, idempotencyKey: msg.idempotencyKey });
    const rec = await db.outboundEmail.create({
      data: { to: msg.to, subject, html: msg.html, text: msg.text, template: msg.template, provider: this.key, status: "sent", externalId: messageId, relatedType: msg.relatedType, relatedId: msg.relatedId },
    });
    return { id: rec.id, status: "sent" as const };
  }
}

export function getEmailProvider(): EmailProvider {
  const key = process.env.EMAIL_PROVIDER || "dev-outbox";
  if (key === "dev-outbox") {
    assertMockAllowed("e-mail (dev-outbox)");
    return new DevOutboxProvider();
  }
  if (key === "brevo") {
    const ep = resolveEndpoint("brevo");
    const sender = parseSender(requireProviderSecret("brevo", "EMAIL_FROM"));
    if (!sender) throw new Error("brevo: EMAIL_FROM érvénytelen (pl. „Bolt <rendeles@example.hu>”).");
    return new BrevoProvider(new BrevoEmailClient({ ...ep, apiKey: requireProviderSecret("brevo", "BREVO_API_KEY"), sender, replyTo: process.env.EMAIL_REPLY_TO?.trim() || undefined }));
  }
  throw new Error(`A(z) "${key}" e-mail szolgáltató nincs integrálva (dev-outbox | brevo).`);
}

export { renderEmail, divisionForTemplate } from "./render";
import { renderEmail, divisionForTemplate } from "./render";

export async function sendTemplated(to: string, template: string, subject: string, paragraphs: string[], opts: { cta?: { label: string; url: string }; relatedType?: string; relatedId?: string; idempotencyKey?: string } = {}) {
  const { html, text } = renderEmail(subject, paragraphs, opts.cta, divisionForTemplate(template));
  return getEmailProvider().send({ to, subject, template, html, text, relatedType: opts.relatedType, relatedId: opts.relatedId, idempotencyKey: opts.idempotencyKey });
}
