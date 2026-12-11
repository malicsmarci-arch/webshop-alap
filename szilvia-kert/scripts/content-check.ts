/**
 * Élesítés előtti tartalomellenőrzés: mi hiányzik még a vállalkozás adataiból?
 * Futtatás: pnpm content:check   (hiányzó KRITIKUS adat esetén 1-es kilépési kóddal tér vissza)
 */
import { existsSync } from "node:fs";
import path from "node:path";
import { SITE } from "../src/config/site";
import { GALLERY } from "../src/content/gallery";

type Level = "KRITIKUS" | "FONTOS" | "AJÁNLOTT";
const todo: [Level, string][] = [];
const need = (ok: unknown, level: Level, msg: string) => void (ok || todo.push([level, msg]));

need(SITE.legal.operatorName, "KRITIKUS", "Jogi adatok: a vállalkozás / egyéni vállalkozó neve (legal.operatorName).");
need(SITE.legal.address, "KRITIKUS", "Jogi adatok: székhely (legal.address).");
need(SITE.legal.taxNumber, "KRITIKUS", "Jogi adatok: adószám (legal.taxNumber).");
need(SITE.legal.registrationNumber, "KRITIKUS", "Jogi adatok: nyilvántartási szám (legal.registrationNumber).");
need(SITE.legal.email, "KRITIKUS", "Jogi adatok: elektronikus levelezési cím az impresszumba (legal.email) – jogszabály írja elő; máshol nem jelenik meg.");
need(SITE.legal.hostingProvider, "KRITIKUS", "Jogi adatok: tárhelyszolgáltató (legal.hostingProvider).");
need(/^https:\/\//.test(process.env.SITE_URL ?? ""), "KRITIKUS", "SITE_URL: a végleges https:// domain (canonical, sitemap).");
need(SITE.social.facebook, "FONTOS", "A Facebook-oldal címe (social.facebook) – enélkül nincs Facebook-hivatkozás az oldalon.");
need(SITE.portrait, "FONTOS", "Valódi portré vagy munka közbeni fotó (portrait) – a mostani kertfotók illusztrációk.");
need(GALLERY.length >= 3, "FONTOS", `Referenciafotók: ${GALLERY.length} db van, legalább 3–6 VALÓDI munka ajánlott (src/content/gallery.ts).`);
need(SITE.bio, "AJÁNLOTT", "Részletes bemutatkozó szöveg (bio).");
need(SITE.phoneHours, "AJÁNLOTT", "Telefonos elérhetőség ideje (phoneHours).");
if (SITE.portrait) need(existsSync(path.join("public", SITE.portrait.src)), "KRITIKUS", `A portré fájlja nem található: public${SITE.portrait.src}`);
for (const g of GALLERY) for (const img of [g.after, g.before]) if (img) need(existsSync(path.join("public", img.src)), "KRITIKUS", `Hiányzó galériakép: public${img.src}`);

if (!todo.length) console.log("Minden üzleti adat megvan – a tartalom élesíthető.");
for (const level of ["KRITIKUS", "FONTOS", "AJÁNLOTT"] as const) {
  const items = todo.filter(([l]) => l === level);
  if (items.length) console.log(`\n${level}\n${items.map(([, m]) => `  - ${m}`).join("\n")}`);
}
process.exit(todo.some(([l]) => l === "KRITIKUS") ? 1 : 0);
