import type { ProviderEndpoint } from "../provider-endpoints";
import { ProviderError, providerFetch, providerTimeoutMs, readLimited } from "../http";
import type { InvoiceInput, InvoiceResult, InvoicingProvider } from "./index";

/**
 * Számlázz.hu Számla Agent adapter (XML, `action-xmlagentxmlfile`, válaszverzió 2).
 *
 * Duplikáció-védelem (egy rendelés = legfeljebb egy számla):
 * 1. Az adatbázis `InvoiceReference.issueKey` egyedi indexe (a szolgáltatás rétegében).
 * 2. Kiállítás előtt lekérdezés rendelésszám alapján (`action-szamla_agent_xml`, `rendelesSzam`):
 *    ha már van számla, azt rögzítjük – nem állítunk ki másodikat.
 * 3. Ha egy korábbi kísérlet kimenete bizonytalan volt (időtúllépés, hálózati hiba, 5xx), és a
 *    lekérdezés sem ad egyértelmű választ, NEM állítunk ki újat: hibát dobunk, a feladat
 *    újrapróbálkozik, végül kézi ellenőrzésre vár (DEAD) – inkább késik a számla, mint duplikálódik.
 *
 * Az Agent-kulcs (`szamlaagentkulcs`) a kérés XML-jében utazik; naplóba, hibaüzenetbe nem kerül.
 * A Számlázz.hu-nak nincs külön teszt-végpontja: fejlesztésből csak hamis szerver érhető el.
 */
export interface SzamlazzConfig extends ProviderEndpoint {
  agentKey: string;
  /** e-számla (PDF elektronikus aláírással) – élesben ajánlott */
  eInvoice?: boolean;
  /** számlaszám-előtag (a Számlázz.hu fiókban előre beállított), pl. "VRL" */
  prefix?: string;
  timeoutMs?: number;
  /** A lekérdezés olyan hibakódjai, amelyek bizonyosan „nincs ilyen számla” jelentésűek (sandbox-próbán rögzítendő). */
  notFoundCodes?: readonly string[];
}

const NS = "http://www.szamlazz.hu";

export function xmlEscape(v: string): string {
  return v
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;")
    // XML 1.0-ban tiltott vezérlőkarakterek
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "");
}

type El = [name: string, value: string | number | boolean | null | undefined | El[]];
function el([name, value]: El, depth = 1): string {
  if (value === null || value === undefined || value === "") return "";
  const pad = "  ".repeat(depth);
  if (Array.isArray(value)) return `${pad}<${name}>\n${value.map((c) => el(c, depth + 1)).join("")}${pad}</${name}>\n`;
  return `${pad}<${name}>${xmlEscape(String(value))}</${name}>\n`;
}
const root = (tag: string, dir: string, body: string) =>
  `<?xml version="1.0" encoding="UTF-8"?>\n<${tag} xmlns="${NS}/${tag}" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:schemaLocation="${NS}/${tag} https://www.szamlazz.hu/szamla/docs/xsds/${dir}/${tag}.xsd">\n${body}</${tag}>\n`;

/** Budapesti naptári nap (YYYY-MM-DD) – a számla dátumai a magyar naptár szerint. */
export function budapestDate(d: Date): string {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Budapest", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/** A számla kiállítási XML-je. Az elemek sorrendje az XSD (sequence) szerinti. */
export function buildInvoiceXml(input: InvoiceInput, cfg: Pick<SzamlazzConfig, "agentKey" | "eInvoice" | "prefix">, now = new Date()): string {
  const day = budapestDate(input.paidAt ?? now);
  const a = input.buyerAddress;
  const body = [
    el(["beallitasok", [["szamlaagentkulcs", cfg.agentKey], ["eszamla", cfg.eInvoice ?? true], ["szamlaLetoltes", false], ["valaszVerzio", 2]]]),
    el([
      "fejlec",
      [
        ["keltDatum", budapestDate(now)],
        ["teljesitesDatum", day],
        ["fizetesiHataridoDatum", day],
        ["fizmod", input.paymentMethodLabel],
        ["penznem", "HUF"],
        ["szamlaNyelve", "hu"],
        ["megjegyzes", `Rendelésszám: ${input.orderNumber}`],
        ["rendelesSzam", input.orderNumber],
        ["szamlaszamElotag", cfg.prefix],
        ["fizetve", input.paid],
      ],
    ]),
    el([
      "vevo",
      [
        ["nev", input.buyerName],
        ["orszag", a.country && a.country !== "HU" ? a.country : undefined],
        ["irsz", a.postalCode],
        ["telepules", a.city],
        ["cim", a.street],
        ["email", input.buyerEmail],
        ["sendEmail", false],
        // 1 = magyar adószámmal rendelkező, -1 = nincs adószáma (magánszemély)
        ["adoalany", input.buyerTaxNumber ? 1 : -1],
        ["adoszam", input.buyerTaxNumber ?? undefined],
      ],
    ]),
    el([
      "tetelek",
      input.lines.map((l): El => [
        "tetel",
        [
          ["megnevezes", l.name],
          ["mennyiseg", l.quantity],
          ["mennyisegiEgyseg", l.kind === "shipping" ? "alkalom" : "db"],
          ["nettoEgysegar", round2(l.netAmount / l.quantity)],
          ["afakulcs", l.vatRate],
          ["nettoErtek", l.netAmount],
          ["afaErtek", l.vatAmount],
          ["bruttoErtek", l.grossAmount],
          ["megjegyzes", l.discountNet > 0 ? `Kedvezmény: ${l.discountNet} Ft (nettó)` : undefined],
        ],
      ]),
    ]),
  ].join("");
  return root("xmlszamla", "agent", body);
}

export function buildQueryXml(orderNumber: string, agentKey: string): string {
  return root("xmlszamlaxml", "agentxml", el(["szamlaagentkulcs", agentKey]) + el(["rendelesSzam", orderNumber]) + el(["pdf", false]));
}

/** Egy elem első előfordulásának szövege (névtér-előtag nélkül vagy azzal). */
export function xmlText(xml: string, tag: string): string | null {
  const m = new RegExp(`<(?:\\w+:)?${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</(?:\\w+:)?${tag}>`).exec(xml);
  if (!m) return null;
  return m[1]
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&")
    .trim();
}

const amount = (s: string | null) => (s === null || s === "" || !Number.isFinite(Number(s)) ? null : Number(s));
const headerError = (res: Response) => {
  const code = res.headers.get("szlahu_error_code");
  if (!code) return null;
  const msg = decodeURIComponent((res.headers.get("szlahu_error") ?? "").replace(/\+/g, " ")).slice(0, 300);
  return { code, msg };
};

export class SzamlazzhuInvoicingProvider implements InvoicingProvider {
  readonly key = "szamlazzhu";
  constructor(private readonly cfg: SzamlazzConfig) {
    if (cfg.agentKey.length < 20) throw new ProviderError("szamlazzhu", "SZAMLAZZ_AGENT_KEY érvénytelen (túl rövid).");
  }
  private get timeout() {
    return this.cfg.timeoutMs ?? providerTimeoutMs(30_000);
  }
  private get isTest() {
    return this.cfg.mode !== "live";
  }

  private async post(field: string, xml: string): Promise<Response> {
    const form = new FormData();
    form.append(field, new Blob([xml], { type: "text/xml" }), "request.xml");
    return providerFetch("szamlazzhu", this.cfg.baseUrl.endsWith("/") ? this.cfg.baseUrl : `${this.cfg.baseUrl}/`, { method: "POST", body: form }, this.timeout);
  }

  /** Meglévő számla rendelésszám alapján: találat, „biztosan nincs”, vagy „nem eldönthető”. */
  async findByOrderNumber(orderNumber: string): Promise<{ found: true; number: string; gross: number | null } | { found: false; certain: boolean; reason: string }> {
    let res: Response;
    try {
      res = await this.post("action-szamla_agent_xml", buildQueryXml(orderNumber, this.cfg.agentKey));
    } catch (e) {
      return { found: false, certain: false, reason: e instanceof Error ? e.message : String(e) };
    }
    const text = await readLimited("szamlazzhu", res).catch(() => "");
    const err = headerError(res);
    if (res.status !== 200) return { found: false, certain: false, reason: `HTTP ${res.status}` };
    if (err) return { found: false, certain: (this.cfg.notFoundCodes ?? []).includes(err.code), reason: `hibakód ${err.code}: ${err.msg}` };
    const number = xmlText(text, "szamlaszam");
    if (!number) return { found: false, certain: false, reason: "a lekérdezés válaszában nincs számlaszám" };
    const totals = xmlText(text, "totalossz");
    return { found: true, number, gross: amount(totals ? xmlText(totals, "brutto") : null) };
  }

  async issue(input: InvoiceInput): Promise<InvoiceResult> {
    const gross = input.lines.reduce((s, l) => s + l.grossAmount, 0);
    if (gross !== input.totals.gross) throw new ProviderError("szamlazzhu", "a sorok összege eltér a végösszegtől – nem állítható ki.");

    const existing = await this.findByOrderNumber(input.orderNumber);
    if (existing.found) return { provider: this.key, externalId: existing.number, number: existing.number, isTest: this.isTest, grossTotal: existing.gross, reusedExisting: true };
    if (input.mayExist && !existing.certain)
      throw new ProviderError("szamlazzhu", `egy korábbi kiállítás kimenete bizonytalan, és a meglévő számla nem zárható ki (${existing.reason}) – új számla nem készül, kézi ellenőrzés szükséges`, { retryable: true });

    const res = await this.post("action-xmlagentxmlfile", buildInvoiceXml(input, this.cfg));
    const text = await readLimited("szamlazzhu", res);
    const err = headerError(res);
    if (res.status >= 500) throw new ProviderError("szamlazzhu", `HTTP ${res.status}`, { retryable: true, ambiguous: true, status: res.status });
    if (res.status !== 200) throw new ProviderError("szamlazzhu", `HTTP ${res.status}`, { retryable: res.status === 429, status: res.status });
    const sikeres = xmlText(text, "sikeres");
    const hibakod = xmlText(text, "hibakod") ?? err?.code ?? null;
    if (hibakod || sikeres === "false") {
      // a Számlázz.hu egyértelmű hibát adott: a számla NEM készült el
      throw new ProviderError("szamlazzhu", `kiállítás elutasítva (${hibakod ?? "?"}): ${(xmlText(text, "hibauzenet") ?? err?.msg ?? "").slice(0, 300)}`, { retryable: true, code: hibakod });
    }
    const number = xmlText(text, "szamlaszam") ?? res.headers.get("szlahu_szamlaszam");
    if (sikeres !== "true" || !number) throw new ProviderError("szamlazzhu", "értelmezhetetlen válasz (nincs számlaszám)", { retryable: true, ambiguous: true });
    return { provider: this.key, externalId: number, number, isTest: this.isTest, grossTotal: amount(xmlText(text, "szamlabrutto") ?? res.headers.get("szlahu_bruttovegosszeg")) };
  }
}
