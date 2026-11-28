/**
 * Központi márkakonfiguráció
 * ==========================
 * MINDEN márkafüggő adat innen jön: név, domain, üzletágak, szlogenek, színek,
 * bizonylat- és tároló-előtagok, e-mail feladó. A felület, az e-mail-sablonok,
 * az admin és a SEO-metaadatok ezt a modult használják – a kódban máshol nem
 * szerepelhet beégetett márkanév (ezt teszt ellenőrzi: `src/config/brand.test.ts`).
 *
 * TEENDŐ A SAJÁT BOLTHOZ: írd át a nevet, a domaint, a szlogeneket, a cégadatokat és a
 * színeket (ezek egyezzenek a `src/app/globals.css` tokenjeivel). Környezeti változóval is
 * felülírható: NEXT_PUBLIC_BRAND_NAME, NEXT_PUBLIC_BRAND_DOMAIN.
 */

import { isDemoEnv, resolveAppUrl } from "./runtime";
export type DivisionKey = "shop" | "pro";

export interface Division {
  key: DivisionKey;
  /** Almárka neve a főmárka után, pl. "Pro" → „MINTABOLT Pro” */
  suffix: string;
  /** Magyar, keresőbarát leírás (navigáció, title, breadcrumb) */
  label: string;
  tagline: string;
  description: string;
  /** Az üzletág nyitóoldala (magyar, SEO-barát URL) */
  href: string;
  /** Akcentusszín világos háttéren (szövegként is ≥ 4,5:1) */
  accent: string;
  /** Akcentusszín sötét háttéren, ≥ 4,5:1 */
  accentOnDark: string;
}

const NAME = process.env.NEXT_PUBLIC_BRAND_NAME ?? "MINTABOLT";
const DOMAIN = process.env.NEXT_PUBLIC_BRAND_DOMAIN ?? "example.hu";

export const DIVISIONS: Record<DivisionKey, Division> = {
  shop: {
    key: "shop",
    suffix: "Shop",
    label: "Webshop",
    tagline: "Válogatott termékek, gyors szállítással.",
    description: "Termékek szín, méret és kiszerelés szerint választható változatokkal, átlátható készlet- és szállítási információval.",
    href: "/termekek",
    accent: "#2f5d62",
    accentOnDark: "#9fd0cc",
  },
  pro: {
    key: "pro",
    suffix: "Pro",
    label: "Partnerprogram",
    tagline: "Partnerportál cégeknek, viszonteladóknak, intézményeknek.",
    description: "Partneri árak, gyorsrendelés és több ügyintéző egy céges fiókban.",
    href: "/partnereknek",
    accent: "#2a2724",
    accentOnDark: "#d9d2c6",
  },
};

export const DIVISION_ORDER: DivisionKey[] = ["shop", "pro"];

export const BRAND = {
  name: NAME,
  /** Megjelenítéshez (pl. szövegtörzsben) */
  display: NAME,
  domain: DOMAIN,
  /** Cégnév – a valós cégadatokkal cserélendő (számla, ÁSZF, lábléc). */
  legalName: `${NAME} – cégadatok rögzítésre várnak`,
  tagline: "Minden, amit keresel – egy helyen.",
  taglineShort: "Webshop magánvásárlóknak és partnereknek",
  shortDescription: "Webshop gyors szállítással, átlátható árakkal és partnerprogrammal.",
  contact: {
    /** Valós cím/telefon/e-mail csak a vállalkozás adatai alapján kerülhet ide. */
    addressPublic: null as string | null,
    phonePublic: null as string | null,
    emailPublic: null as string | null,
  },
  email: {
    /** Tervezett feladó – éles e-mail szolgáltató nélkül semmi nem megy ki (dev-outbox). */
    from: `${NAME} <noreply@${DOMAIN}>`,
    replyTo: `info@${DOMAIN}`,
  },
  /** Bizonylatszám-előtagok (évenként induló sorszámmal) */
  documents: { order: "WEB", rma: "RMA" },
  /** Cookie / böngészőtároló előtag (márkafüggetlen belső azonosító) */
  storagePrefix: "ws",
  /** Cikkszám-előtag a saját katalógusban */
  skuPrefix: "MB",
  /** Színek e-mailhez, OG-képhez, meta theme-colorhoz – egyeznek a CSS-tokenekkel */
  theme: {
    paper: "#f3f1ec",
    ink: "#151515",
    muted: "#5d5850",
    bronze: "#2f5d62",
    line: "#dcd6cc",
  },
  locale: "hu-HU",
  currency: "HUF",
  defaultVatRate: 27,
} as const;

export function divisionName(key: DivisionKey): string {
  return `${BRAND.name} ${DIVISIONS[key].suffix}`;
}

/** Cookie- és tárolókulcs a márka-előtaggal (pl. ws_session) */
export function storageKey(name: string): string {
  return `${BRAND.storagePrefix}_${name}`;
}

export const IS_DEMO_ENV = isDemoEnv(); // development / test / local-demo / staging (src/config/runtime.ts)
export const PUBLIC_INDEXING = process.env.PUBLIC_INDEXING === "true";
export const APP_URL = resolveAppUrl() ?? "http://localhost:3000";
