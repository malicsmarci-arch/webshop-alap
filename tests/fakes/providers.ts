/**
 * Hamis szolgáltatói szerverek (Barion, Számlázz.hu Számla Agent, Brevo) az adapterek teszteléséhez.
 * Helyi loopback HTTP-n futnak, valódi kulcs és hálózat nélkül. A viselkedésük a dokumentált
 * protokollt követi, és hibainjektálást is tud (időtúllépés, 5xx, elutasítás).
 */
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { randomUUID } from "node:crypto";

async function body(req: IncomingMessage): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const c of req) chunks.push(c as Buffer);
  return Buffer.concat(chunks);
}

async function listen(handler: (req: IncomingMessage, res: ServerResponse, raw: Buffer) => Promise<unknown> | unknown) {
  const server: Server = createServer(async (req, res) => {
    const raw = await body(req);
    try {
      await handler(req, res, raw);
    } catch (e) {
      res.writeHead(500).end(String(e));
    }
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const { port } = server.address() as AddressInfo;
  return { url: `http://127.0.0.1:${port}`, close: () => new Promise<void>((r) => server.close(() => r())) };
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const json = (res: ServerResponse, status: number, data: unknown) => res.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify(data));

// ───────────────────────────── Barion ─────────────────────────────
export interface FakeBarionPayment {
  paymentId: string;
  status: string;
  total: number;
  currency: string;
  request: Record<string, unknown>;
}

export async function startFakeBarion(posKey: string) {
  const payments = new Map<string, FakeBarionPayment>();
  const calls: Array<{ path: string; method: string }> = [];
  const s = await listen(async (req, res, raw) => {
    const u = new URL(req.url ?? "/", "http://x");
    calls.push({ path: u.pathname, method: req.method ?? "" });
    if (req.method === "POST" && u.pathname === "/v2/Payment/Start") {
      const b = JSON.parse(raw.toString("utf8")) as Record<string, unknown> & { Transactions: Array<{ Total: number }> };
      if (b.POSKey !== posKey) return json(res, 401, { Errors: [{ ErrorCode: "AuthenticationFailed", Title: "Authentication failed" }] });
      for (const f of ["PaymentType", "GuestCheckOut", "FundingSources", "PaymentRequestId", "RedirectUrl", "CallbackUrl", "Transactions", "Locale", "Currency"])
        if (b[f] === undefined) return json(res, 400, { Errors: [{ ErrorCode: "ModelValidationError", Title: `${f} is required` }] });
      const paymentId = randomUUID().replace(/-/g, "");
      payments.set(paymentId, { paymentId, status: "Prepared", total: b.Transactions[0].Total, currency: String(b.Currency), request: b });
      return json(res, 200, { PaymentId: paymentId, PaymentRequestId: b.PaymentRequestId, Status: "Prepared", GatewayUrl: `${s.url}/Pay?Id=${paymentId}`, Errors: [] });
    }
    if (req.method === "GET" && u.pathname === "/v2/Payment/GetPaymentState") {
      if (u.searchParams.get("POSKey") !== posKey) return json(res, 401, { Errors: [{ ErrorCode: "AuthenticationFailed", Title: "Authentication failed" }] });
      const p = payments.get(u.searchParams.get("PaymentId") ?? "");
      if (!p) return json(res, 400, { Errors: [{ ErrorCode: "PaymentNotFound", Title: "Payment not found" }] });
      return json(res, 200, { PaymentId: p.paymentId, PaymentRequestId: p.request.PaymentRequestId, Status: p.status, Total: p.total, Currency: p.currency, FundingSource: "BankCard", Errors: [] });
    }
    res.writeHead(404).end();
  });
  return {
    ...s,
    payments,
    calls,
    setStatus: (id: string, status: string) => (payments.get(id)!.status = status),
    setReportedTotal: (id: string, total: number) => (payments.get(id)!.total = total),
  };
}

// ───────────────────────── Számlázz.hu Agent ─────────────────────────
/** multipart/form-data: az első mező neve és tartalma (a Számla Agent egyetlen XML-fájlt kap). */
function parseMultipart(raw: Buffer, contentType: string): { field: string; content: string } | null {
  const boundary = /boundary=(?:"([^"]+)"|([^;]+))/.exec(contentType);
  if (!boundary) return null;
  const text = raw.toString("utf8");
  const part = text.split(`--${boundary[1] ?? boundary[2]}`).find((p) => p.includes("Content-Disposition"));
  if (!part) return null;
  const field = /name="([^"]+)"/.exec(part)?.[1] ?? "";
  const content = part.slice(part.indexOf("\r\n\r\n") + 4).replace(/\r\n$/, "");
  return { field, content };
}
const tag = (xml: string, t: string) => new RegExp(`<${t}>([\\s\\S]*?)</${t}>`).exec(xml)?.[1] ?? null;
const unescape = (s: string) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");

export interface FakeInvoice {
  number: string;
  orderNumber: string;
  gross: number;
  net: number;
  xml: string;
}

export async function startFakeSzamlazz(agentKey: string) {
  const invoices: FakeInvoice[] = [];
  const requests: Array<{ field: string; xml: string }> = [];
  /** a következő kiállítás: létrejön, de a válasz késik (→ időtúllépés az adapterben) */
  let nextCreateDelayMs = 0;
  /** a következő kiállítás: egyértelmű elutasítás, a számla NEM jön létre */
  let nextCreateReject: string | null = null;
  /** a következő N lekérdezés: 503 (nem eldönthető) */
  let queryOutage = 0;
  let seq = 0;
  const s = await listen(async (req, res, raw) => {
    const mp = parseMultipart(raw, req.headers["content-type"] ?? "");
    if (req.method !== "POST" || !mp) return void res.writeHead(400).end();
    requests.push({ field: mp.field, xml: mp.content });
    const key = tag(mp.content, "szamlaagentkulcs");
    if (key !== agentKey) return void res.writeHead(200, { szlahu_error_code: "3", szlahu_error: encodeURIComponent("Sikertelen bejelentkezés") }).end("");
    if (mp.field === "action-szamla_agent_xml") {
      if (queryOutage > 0) {
        queryOutage--;
        return void res.writeHead(503).end("");
      }
      const order = unescape(tag(mp.content, "rendelesSzam") ?? "");
      const inv = invoices.find((i) => i.orderNumber === order);
      if (!inv) return void res.writeHead(200, { szlahu_error_code: "7", szlahu_error: encodeURIComponent("Nincs ilyen számla") }).end("");
      res.writeHead(200, { "content-type": "application/xml" });
      return void res.end(`<?xml version="1.0" encoding="UTF-8"?><szamla xmlns="http://www.szamlazz.hu/szamla"><alap><szamlaszam>${inv.number}</szamlaszam><rendelesszam>${inv.orderNumber}</rendelesszam></alap><osszegek><totalossz><netto>${inv.net}</netto><brutto>${inv.gross}</brutto></totalossz></osszegek></szamla>`);
    }
    if (mp.field === "action-xmlagentxmlfile") {
      if (nextCreateReject) {
        const msg = nextCreateReject;
        nextCreateReject = null;
        res.writeHead(200, { "content-type": "application/xml", szlahu_error_code: "57", szlahu_error: encodeURIComponent(msg) });
        return void res.end(`<?xml version="1.0" encoding="UTF-8"?><xmlszamlavalasz xmlns="http://www.szamlazz.hu/xmlszamlavalasz"><sikeres>false</sikeres><hibakod>57</hibakod><hibauzenet>${msg}</hibauzenet></xmlszamlavalasz>`);
      }
      const items = [...mp.content.matchAll(/<tetel>([\s\S]*?)<\/tetel>/g)].map((m) => ({ net: Number(tag(m[1], "nettoErtek")), gross: Number(tag(m[1], "bruttoErtek")) }));
      const inv: FakeInvoice = {
        number: `WEB-2026-${String(++seq).padStart(4, "0")}`,
        orderNumber: unescape(tag(mp.content, "rendelesSzam") ?? ""),
        gross: items.reduce((a, b) => a + b.gross, 0),
        net: items.reduce((a, b) => a + b.net, 0),
        xml: mp.content,
      };
      invoices.push(inv);
      const delay = nextCreateDelayMs;
      nextCreateDelayMs = 0;
      if (delay) await sleep(delay);
      res.writeHead(200, { "content-type": "application/xml", szlahu_szamlaszam: inv.number, szlahu_bruttovegosszeg: String(inv.gross) });
      return void res.end(`<?xml version="1.0" encoding="UTF-8"?><xmlszamlavalasz xmlns="http://www.szamlazz.hu/xmlszamlavalasz"><sikeres>true</sikeres><szamlaszam>${inv.number}</szamlaszam><szamlanetto>${inv.net}</szamlanetto><szamlabrutto>${inv.gross}</szamlabrutto></xmlszamlavalasz>`);
    }
    res.writeHead(400).end();
  });
  return {
    ...s,
    invoices,
    requests,
    delayNextCreate: (ms: number) => (nextCreateDelayMs = ms),
    rejectNextCreate: (msg: string) => (nextCreateReject = msg),
    failQueries: (n: number) => (queryOutage = n),
  };
}

// ───────────────────────────── Brevo ─────────────────────────────
export interface FakeBrevoMail {
  messageId: string;
  body: { sender: { email: string; name?: string }; to: Array<{ email: string }>; subject: string; htmlContent: string; textContent?: string; tags?: string[]; headers?: Record<string, string> };
}

export async function startFakeBrevo(apiKey: string) {
  const delivered: FakeBrevoMail[] = [];
  const byIdempotency = new Map<string, string>();
  let failNext = 0;
  const s = await listen(async (req, res, raw) => {
    if (req.method !== "POST" || req.url !== "/v3/smtp/email") return void res.writeHead(404).end();
    if (req.headers["api-key"] !== apiKey) return json(res, 401, { code: "unauthorized", message: "Key not found" });
    if (failNext > 0) {
      failNext--;
      return json(res, 503, { code: "service_unavailable" });
    }
    const b = JSON.parse(raw.toString("utf8")) as FakeBrevoMail["body"];
    if (!b.sender?.email || !b.to?.length || !b.subject || !b.htmlContent) return json(res, 400, { code: "missing_parameter" });
    const idem = b.headers?.IdempotencyKey;
    if (idem && byIdempotency.has(idem)) return json(res, 201, { messageId: byIdempotency.get(idem) });
    const messageId = `<${randomUUID()}@smtp-relay.fake>`;
    if (idem) byIdempotency.set(idem, messageId);
    delivered.push({ messageId, body: b });
    return json(res, 201, { messageId });
  });
  return { ...s, delivered, failNext: (n: number) => (failNext = n) };
}
