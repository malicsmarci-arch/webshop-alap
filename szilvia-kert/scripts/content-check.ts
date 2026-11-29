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

need(SITE.phone, "KRITIKUS", "Telefonszám (src/config/site.ts → phone) – enélkül nincs „Hívás” gomb.");
need(SITE.email, "KRITIKUS", "E-mail-cím (email) – az adatkezelési tájékoztatóhoz és az impresszumhoz is kell.");
need(SITE.legal.operatorName, "KRITIKUS", "Jogi adatok: a vállalkozás / egyéni vállalkozó neve (legal.operatorName).");
need(SITE.legal.address, "KRITIKUS", "Jogi adatok: székhely (legal.address).");
need(SITE.legal.taxNumber, "KRITIKUS", "Jogi adatok: adószám (legal.taxNumber).");
need(SITE.legal.registrationNumber, "KRITIKUS", "Jogi adatok: nyilvántartási szám (legal.registrationNumber).");
need(SITE.legal.hostingProvider, "KRITIKUS", "Jogi adatok: tárhelyszolgáltató (legal.hostingProvider).");
need(/^https:\/\//.test(process.env.SITE_URL ?? ""), "KRITIKUS", "SITE_URL: a végleges https:// domain (canonical, sitemap).");
need(SITE.bio, "FONTOS", "Bemutatkozó szöveg Szilvia saját szavaival (bio).");
need(SITE.portrait, "FONTOS", "Portréfotó (portrait) – a bizalomépítés legerősebb eleme.");
need(GALLERY.length >= 3, "FONTOS", `Referenciafotók: ${GALLERY.length} db van, legalább 3–6 valódi munka ajánlott (src/content/gallery.ts).`);
need(SITE.phoneHours, "AJÁNLOTT", "Telefonos elérhetőség ideje (phoneHours).");
need(SITE.social.facebook || SITE.social.instagram, "AJÁNLOTT", "Közösségimédia-oldal (social).");
if (SITE.portrait) need(existsSync(path.join("public", SITE.portrait.src)), "KRITIKUS", `A portré fájlja nem található: public${SITE.portrait.src}`);
for (const g of GALLERY) for (const img of [g.after, g.before]) if (img) need(existsSync(path.join("public", img.src)), "KRITIKUS", `Hiányzó galériakép: public${img.src}`);

if (!todo.length) console.log("Minden üzleti adat megvan – a tartalom élesíthető.");
for (const level of ["KRITIKUS", "FONTOS", "AJÁNLOTT"] as const) {
  const items = todo.filter(([l]) => l === level);
  if (items.length) console.log(`\n${level}\n${items.map(([, m]) => `  - ${m}`).join("\n")}`);
}
process.exit(todo.some(([l]) => l === "KRITIKUS") ? 1 : 0);
