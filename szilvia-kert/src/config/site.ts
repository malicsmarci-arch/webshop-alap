/**
 * A vállalkozás adatai EGY helyen.
 *
 * A `null` érték azt jelenti: Szilviától még nem kaptuk meg. A felület ehhez igazodik
 * (pl. telefonszám nélkül nincs „Hívás” gomb) – kitalált adat sehol nem jelenik meg.
 * A hiányzó adatok listája: `pnpm content:check`.
 */
export interface SiteConfig {
  /** MUNKANÉV – a végleges vállalkozásnevet Szilvia erősíti meg. */
  name: string;
  shortName: string;
  owner: string;
  tagline: string;
  baseTown: string;
  region: string;
  /** nemzetközi formátum szóköz nélkül, pl. "+36301234567" */
  phone: string | null;
  email: string | null;
  /** pl. "Hétfő–péntek 8–17 óra" – a hívás gomb mellett jelenik meg */
  phoneHours: string | null;
  social: { facebook: string | null; instagram: string | null };
  /** Bemutatkozás (Szilvia saját szavaival), bekezdésenként. */
  bio: string[] | null;
  /** Portré: a fájl a public/ alá kerül, pl. { src: "/kepek/szilvia.jpg", width: 1200, height: 1500, alt: "…" } */
  portrait: { src: string; width: number; height: number; alt: string } | null;
  /** Impresszum és adatkezelési tájékoztató adatai. */
  legal: {
    operatorName: string | null;
    address: string | null;
    taxNumber: string | null;
    registrationNumber: string | null;
    hostingProvider: string | null;
  };
}

// A NEXT_PUBLIC_SITE_* változók csak az automata tesztekhez és előnézethez valók;
// a végleges adatokat ide, a fájlba kell beírni.
const env = (k: string | undefined) => (k && k.trim() ? k.trim() : null);

export const SITE: SiteConfig = {
  name: "Szilvia Kertgondozás",
  shortName: "Szilvia kertje",
  owner: "Szilvia",
  tagline: "Kertgondozás Keszthelyen és a Balaton nyugati partján",
  baseTown: "Keszthely",
  region: "Balaton nyugati térsége",
  phone: env(process.env.NEXT_PUBLIC_SITE_PHONE),
  email: env(process.env.NEXT_PUBLIC_SITE_EMAIL),
  phoneHours: null,
  social: { facebook: null, instagram: null },
  bio: null,
  portrait: null,
  legal: { operatorName: null, address: null, taxNumber: null, registrationNumber: null, hostingProvider: null },
};

/** "+36301234567" → "+36 30 123 4567" */
export function formatPhone(phone: string): string {
  const m = /^\+36(\d{1,2})(\d{3})(\d{3,4})$/.exec(phone);
  return m ? `+36 ${m[1]} ${m[2]} ${m[3]}` : phone;
}

export const NAV = [
  { href: "/szolgaltatasok", label: "Szolgáltatások" },
  { href: "/szolgaltatasi-terulet", label: "Hol dolgozom" },
  { href: "/rolam", label: "Rólam" },
] as const;
