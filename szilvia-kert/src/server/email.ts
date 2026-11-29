import "server-only";
import { SITE } from "@/config/site";
import { log } from "./log";

/**
 * E-mail-küldés. Szolgáltatók:
 *  - log   (alapértelmezés): nem küld, csak naplózza, hogy küldene – fejlesztéshez, előnézethez.
 *  - brevo: Brevo tranzakciós API (POST /v3/smtp/email). A webshop-sablon adapterének egyszerűsített változata.
 */
export interface Mail {
  to: string;
  subject: string;
  html: string;
  text: string;
  replyTo?: string;
  attachments?: { name: string; content: Buffer }[];
  idempotencyKey?: string;
}

export type MailResult = "sent" | "skipped";

export function parseSender(raw: string): { name: string; email: string } | null {
  const m = /^\s*(?:"?([^"<]*?)"?\s*<([^<>\s]+@[^<>\s]+\.[^<>\s]+)>|([^<>\s]+@[^<>\s]+\.[^<>\s]+))\s*$/.exec(raw);
  if (!m) return null;
  const email = (m[2] ?? m[3]).trim();
  return { name: (m[1] ?? "").trim() || email, email };
}

export async function sendMail(mail: Mail): Promise<MailResult> {
  const provider = process.env.EMAIL_PROVIDER || "log";
  if (provider === "log") {
    log.info("e-mail (log szolgáltató, nem ment ki)", { subject: mail.subject, attachments: mail.attachments?.length ?? 0 });
    return "skipped";
  }
  if (provider !== "brevo") throw new Error(`Ismeretlen EMAIL_PROVIDER: ${provider}`);
  const apiKey = process.env.BREVO_API_KEY ?? "";
  const sender = parseSender(process.env.EMAIL_FROM ?? "");
  if (apiKey.length < 20 || !sender) throw new Error("Brevo: BREVO_API_KEY vagy EMAIL_FROM hiányzik / érvénytelen.");
  const body = {
    sender,
    to: [{ email: mail.to }],
    ...(mail.replyTo ? { replyTo: { email: mail.replyTo } } : {}),
    subject: mail.subject,
    htmlContent: mail.html,
    textContent: mail.text,
    ...(mail.attachments?.length ? { attachment: mail.attachments.map((a) => ({ name: a.name, content: a.content.toString("base64") })) } : {}),
    ...(mail.idempotencyKey ? { headers: { IdempotencyKey: mail.idempotencyKey.slice(0, 200) } } : {}),
  };
  const res = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: { "api-key": apiKey, "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) throw new Error(`Brevo: a küldés sikertelen (HTTP ${res.status}).`);
  return "sent";
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Egyszerű, levelezőkben megbízhatóan megjelenő levélsablon: címsor, sorok, opcionális gomb. */
export function renderMail(opts: { heading: string; intro?: string; rows?: [string, string][]; paragraphs?: string[]; cta?: { label: string; url: string } }): { html: string; text: string } {
  const rows = (opts.rows ?? []).map(([k, v]) => `<tr><td style="padding:6px 16px 6px 0;color:#5b6b60;vertical-align:top;white-space:nowrap">${esc(k)}</td><td style="padding:6px 0;color:#15231a">${esc(v).replace(/\n/g, "<br>")}</td></tr>`).join("");
  const paras = (opts.paragraphs ?? []).map((p) => `<p style="margin:0 0 14px">${esc(p)}</p>`).join("");
  const cta = opts.cta ? `<p style="margin:24px 0 0"><a href="${esc(opts.cta.url)}" style="display:inline-block;background:#1e3b2c;color:#ffffff;padding:12px 20px;border-radius:999px;text-decoration:none;font-weight:600">${esc(opts.cta.label)}</a></p>` : "";
  const html = `<!doctype html><html lang="hu"><body style="margin:0;background:#f4f7f0;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.55;color:#15231a"><div style="max-width:560px;margin:0 auto;padding:28px 20px"><h1 style="font-size:22px;margin:0 0 14px;color:#1e3b2c">${esc(opts.heading)}</h1>${opts.intro ? `<p style="margin:0 0 14px">${esc(opts.intro)}</p>` : ""}${rows ? `<table style="border-collapse:collapse;margin:0 0 14px">${rows}</table>` : ""}${paras}${cta}<p style="margin:28px 0 0;color:#5b6b60;font-size:13px">${esc(SITE.name)}</p></div></body></html>`;
  const text = [opts.heading, "", opts.intro, ...(opts.rows ?? []).map(([k, v]) => `${k}: ${v}`), "", ...(opts.paragraphs ?? []), opts.cta ? `${opts.cta.label}: ${opts.cta.url}` : "", "", SITE.name].filter((l) => l !== undefined).join("\n");
  return { html, text };
}
