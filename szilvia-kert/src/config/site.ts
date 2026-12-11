/**
 * A vállalkozás adatai EGY helyen.
 *
 * A `null` érték azt jelenti: még nem kaptuk meg. A felület ehhez igazodik – kitalált adat sehol nem jelenik meg.
 * A kapcsolattartás KIZÁRÓLAG telefonon történik (Szilvia kérése): e-mail-cím és űrlap nincs az oldalon.
 */
export interface SiteConfig {
  name: string;
  slogan: string;
  owner: string;
  tagline: string;
  baseTown: string;
  /** nemzetközi formátum szóköz nélkül */
  phone: string;
  /** pl. "Hétfő–péntek 8–17 óra" – a hívás gomb mellett jelenik meg */
  phoneHours: string | null;
  social: { facebook: string | null; instagram: string | null };
  /** Bemutatkozás bekezdésenként (többes szám első személyben). */
  bio: string[] | null;
  /** Valódi portré: { src: "/kepek/szilvia.jpg", width, height, alt } */
  portrait: { src: string; width: number; height: number; alt: string } | null;
  /** Az impresszum adatai. Az e-mail-cím csak itt jelenik meg (jogszabály írja elő), máshol nem. */
  legal: { operatorName: string | null; address: string | null; taxNumber: string | null; registrationNumber: string | null; hostingProvider: string | null; email: string | null };
}

export const SITE: SiteConfig = {
  name: "Silvania kert",
  slogan: "Szakértelemmel, szívvel.",
  owner: "Szilvia",
  tagline: "Kertfenntartás és kertépítés Keszthelyen és a Balaton környékén",
  baseTown: "Keszthely",
  phone: "+36303352249",
  phoneHours: null,
  social: { facebook: null, instagram: null },
  bio: null,
  portrait: null,
  legal: { operatorName: null, address: null, taxNumber: null, registrationNumber: null, hostingProvider: null, email: null },
};

/** Amit Szilvia megerősített (2026. december) – a „Miért minket?” rész ezekből áll. */
export const STRENGTHS = [
  { title: "Szakirányú végzettség", text: "Dísznövénykertész szakképzettség." },
  { title: "Közel 20 év tapasztalat", text: "Két évtized a szakmában." },
  { title: "Helyi, megbízható", text: "Keszthelyről, a környék kertjeit ismerve." },
  { title: "Rugalmas időpont", text: "Az Önnek megfelelő időpontban." },
] as const;

/** "+36303352249" → "+36 30 335 2249" */
export function formatPhone(phone: string): string {
  const m = /^\+36(\d{2})(\d{3})(\d{4})$/.exec(phone);
  return m ? `+36 ${m[1]} ${m[2]} ${m[3]}` : phone;
}

export const NAV = [
  { href: "/szolgaltatasok", label: "Szolgáltatások" },
  { href: "/kertepites", label: "Kertépítés" },
  { href: "/szolgaltatasi-terulet", label: "Hol dolgozunk" },
  { href: "/rolunk", label: "Rólunk" },
  { href: "/kapcsolat", label: "Kapcsolat" },
] as const;
