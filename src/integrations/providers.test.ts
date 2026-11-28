import { describe, expect, it } from "vitest";
import { isLoopbackUrl, resolveEndpoint } from "./provider-endpoints";
import { barionCallbackPaymentId, BarionPaymentProvider, isBarionPaymentId, mapBarionStatus } from "./payment/barion";
import { budapestDate, buildInvoiceXml, buildQueryXml, xmlEscape, xmlText } from "./invoicing/szamlazzhu";
import { parseSender } from "./email/brevo";
import type { InvoiceInput } from "./invoicing";

const integrated = { PAYMENT_PROVIDER: ["barion"], INVOICING_PROVIDER: ["szamlazzhu"], EMAIL_PROVIDER: ["brevo"] };

describe("szolgáltatói végpontok – fail closed", () => {
  it("staging: valódi szolgáltató soha", () => {
    for (const p of ["barion", "szamlazzhu", "brevo"] as const)
      expect(() => resolveEndpoint(p, { APP_ENV: "staging", BARION_API_BASE: "http://127.0.0.1:1" }, integrated)).toThrow(/staging/);
  });
  it("production: csak LIVE_PROVIDERS + jóváhagyás mellett, a hivatalos éles végponttal, felülírás nélkül", () => {
    const prod = { APP_ENV: "production", PRODUCTION_LAUNCH_APPROVED: "true" };
    expect(() => resolveEndpoint("barion", prod)).toThrow(/LIVE_PROVIDERS/); // a valódi lista üres
    expect(() => resolveEndpoint("barion", { APP_ENV: "production" }, integrated)).toThrow(/PRODUCTION_LAUNCH_APPROVED/);
    expect(() => resolveEndpoint("barion", { ...prod, BARION_API_BASE: "http://127.0.0.1:9" }, integrated)).toThrow(/nem írható felül/);
    expect(resolveEndpoint("barion", prod, integrated)).toEqual({ baseUrl: "https://api.barion.com", mode: "live" });
    expect(resolveEndpoint("szamlazzhu", prod, integrated)).toEqual({ baseUrl: "https://www.szamlazz.hu/szamla", mode: "live" });
    expect(resolveEndpoint("brevo", prod, integrated)).toEqual({ baseUrl: "https://api.brevo.com/v3", mode: "live" });
  });
  it("fejlesztés: kifejezett végpont kell – hamis szerver vagy hivatalos sandbox; Számlázz.hu-nál csak hamis szerver", () => {
    const dev = { NODE_ENV: "development" };
    expect(() => resolveEndpoint("barion", dev)).toThrow(/kifejezetten meg kell adni/);
    expect(resolveEndpoint("barion", { ...dev, BARION_API_BASE: "http://127.0.0.1:4010/" })).toEqual({ baseUrl: "http://127.0.0.1:4010", mode: "fake" });
    expect(resolveEndpoint("barion", { ...dev, BARION_API_BASE: "https://api.test.barion.com" }).mode).toBe("sandbox");
    expect(() => resolveEndpoint("barion", { ...dev, BARION_API_BASE: "https://api.barion.com" })).toThrow(/nem engedélyezett/);
    expect(() => resolveEndpoint("szamlazzhu", { ...dev, SZAMLAZZ_API_URL: "https://www.szamlazz.hu/szamla/" })).toThrow(/nem engedélyezett/);
    expect(resolveEndpoint("brevo", { ...dev, BREVO_API_BASE: "https://api.brevo.com/v3" }).mode).toBe("sandbox"); // drop-fejléccel
    expect(() => resolveEndpoint("brevo", { ...dev, BREVO_API_BASE: "https://evil.example.com/v3" })).toThrow(/nem engedélyezett/);
  });
  it("loopback-felismerés", () => {
    expect(isLoopbackUrl("http://localhost:3000")).toBe(true);
    expect(isLoopbackUrl("http://127.0.0.1.evil.com")).toBe(false);
    expect(isLoopbackUrl("ftp://127.0.0.1")).toBe(false);
  });
});

describe("Barion", () => {
  it("állapotleképezés: csak a végállapot vált; köztes/ismeretlen = PENDING", () => {
    expect(mapBarionStatus("Succeeded")).toBe("SUCCEEDED");
    expect(mapBarionStatus("Failed")).toBe("FAILED");
    expect(mapBarionStatus("Canceled")).toBe("CANCELLED");
    expect(mapBarionStatus("Expired")).toBe("CANCELLED");
    for (const s of ["Prepared", "Started", "InProgress", "Waiting", "Reserved", "Authorized", "PartiallySucceeded", "Valami"]) expect(mapBarionStatus(s)).toBe("PENDING");
  });
  it("visszahívás törzse: form és JSON, csak GUID formátumú azonosító", () => {
    const id = "0123456789abcdef0123456789abcdef";
    expect(barionCallbackPaymentId(`PaymentId=${id}`, "application/x-www-form-urlencoded")).toBe(id);
    expect(barionCallbackPaymentId(`paymentId=${id}`, null)).toBe(id);
    expect(barionCallbackPaymentId(JSON.stringify({ PaymentId: id }), "application/json")).toBe(id);
    expect(barionCallbackPaymentId("PaymentId=../../etc", null)).toBeNull();
    expect(barionCallbackPaymentId("{nem json", "application/json")).toBeNull();
    expect(isBarionPaymentId("0b5fe3b7-7f43-4cf2-9b1a-6c0f1f0d2a11")).toBe(true);
  });
  it("hibás POSKey / kedvezményezett: nem példányosítható", () => {
    const base = { baseUrl: "http://127.0.0.1:1", mode: "fake" as const, appUrl: "https://x.test" };
    expect(() => new BarionPaymentProvider({ ...base, posKey: "nem-guid", payee: "a@b.hu" })).toThrow(/POS_KEY/);
    expect(() => new BarionPaymentProvider({ ...base, posKey: "0b5fe3b7-7f43-4cf2-9b1a-6c0f1f0d2a11", payee: "nem-email" })).toThrow(/PAYEE/);
  });
});

describe("Számlázz.hu XML", () => {
  const input: InvoiceInput = {
    idempotencyKey: "invoice:x",
    orderNumber: "VRL-2026-00042",
    buyerName: "Kovács & Társa <Kft.>",
    buyerTaxNumber: "12345678-2-13",
    buyerEmail: "vevo@example.test",
    buyerAddress: { postalCode: "8360", city: "Keszthely", street: "Fő utca 1." },
    paymentMethodLabel: "Bankkártya",
    paid: true,
    paidAt: new Date("2026-11-21T23:30:00Z"), // Budapesten már 22-e
    lines: [
      { kind: "item", name: "Panel", quantity: 3, unitPriceNet: 10000, discountNet: 1000, netAmount: 29000, vatRate: 27, vatAmount: 7830, grossAmount: 36830 },
      { kind: "shipping", name: "Szállítás", quantity: 1, unitPriceNet: 5000, discountNet: 0, netAmount: 5000, vatRate: 27, vatAmount: 1350, grossAmount: 6350 },
    ],
    totals: { net: 34000, vat: 9180, gross: 43180 },
  };
  it("elemsorrend, escape, dátum (Budapest), adóalany, kedvezmény-megjegyzés; nem kér PDF-et", () => {
    const xml = buildInvoiceXml(input, { agentKey: "k".repeat(30), eInvoice: true, prefix: "VRL" }, new Date("2026-11-22T08:00:00Z"));
    const order = ["<beallitasok>", "<szamlaagentkulcs>", "<eszamla>", "<szamlaLetoltes>", "<valaszVerzio>", "<fejlec>", "<keltDatum>", "<teljesitesDatum>", "<fizetesiHataridoDatum>", "<fizmod>", "<penznem>", "<szamlaNyelve>", "<megjegyzes>", "<rendelesSzam>", "<szamlaszamElotag>", "<fizetve>", "<vevo>", "<nev>", "<irsz>", "<telepules>", "<cim>", "<email>", "<sendEmail>", "<adoalany>", "<adoszam>", "<tetelek>", "<tetel>", "<megnevezes>", "<mennyiseg>", "<mennyisegiEgyseg>", "<nettoEgysegar>", "<afakulcs>", "<nettoErtek>", "<afaErtek>", "<bruttoErtek>"];
    const pos = order.map((t) => xml.indexOf(t));
    expect(pos.every((p) => p >= 0)).toBe(true);
    expect([...pos].sort((a, b) => a - b)).toEqual(pos);
    expect(xml).toContain("<nev>Kovács &amp; Társa &lt;Kft.&gt;</nev>");
    expect(xml).toContain("<teljesitesDatum>2026-11-22</teljesitesDatum>");
    expect(xml).toContain("<szamlaLetoltes>false</szamlaLetoltes>");
    expect(xml).toContain("<adoalany>1</adoalany>");
    expect(xml).toContain("<nettoEgysegar>9666.67</nettoEgysegar>");
    expect(xml).toContain("<megjegyzes>Kedvezmény: 1000 Ft (nettó)</megjegyzes>");
    expect(xml).toContain('xmlns="http://www.szamlazz.hu/xmlszamla"');
    expect(buildInvoiceXml({ ...input, buyerTaxNumber: null }, { agentKey: "k".repeat(30) })).toContain("<adoalany>-1</adoalany>");
  });
  it("lekérdezés rendelésszám alapján; válasz-értelmezés", () => {
    expect(buildQueryXml("VRL-1", "k".repeat(30))).toMatch(/<xmlszamlaxml[\s\S]*<rendelesSzam>VRL-1<\/rendelesSzam>[\s\S]*<pdf>false<\/pdf>/);
    expect(xmlText("<a><szamlaszam> X&amp;Y </szamlaszam></a>", "szamlaszam")).toBe("X&Y");
    expect(xmlText("<ns:sikeres>true</ns:sikeres>", "sikeres")).toBe("true");
    expect(xmlText("<x/>", "szamlaszam")).toBeNull();
    expect(xmlEscape("a\u0001b'\"")).toBe("ab&apos;&quot;");
    expect(budapestDate(new Date("2026-03-29T00:30:00Z"))).toBe("2026-03-29");
  });
});

describe("Brevo feladó", () => {
  it("„Név <cím>” és puszta cím", () => {
    expect(parseSender("Bolt <rendeles@example.hu>")).toEqual({ name: "Bolt", email: "rendeles@example.hu" });
    expect(parseSender('"Bolt Kft." <a@b.hu>')).toEqual({ name: "Bolt Kft.", email: "a@b.hu" });
    expect(parseSender("a@b.hu")).toEqual({ name: "a@b.hu", email: "a@b.hu" });
    expect(parseSender("nem cím")).toBeNull();
  });
});
