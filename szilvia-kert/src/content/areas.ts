/**
 * Szolgáltatási terület. A lista NEM végleges: Szilvia megerősítése után bővíthető vagy szűkíthető.
 * Új település: egy új elem ide (a térképre a `map` koordinátával kerül fel).
 *
 * Tudatos döntés: nincs településenként külön, egymást másoló „SEO-oldal”. Egy tartalmas oldal van
 * (/szolgaltatasi-terulet), településenként saját szakasszal. Külön oldal akkor indokolt, ha lesz
 * hozzá valódi helyi tartalom (referenciafotók, helyi munkák) – lásd docs/DONTESEK.md.
 */
export interface Area {
  slug: string;
  name: string;
  /** „Keszthelyen”, „Hévízen” */
  inTown: string;
  text: string;
  typical: string[];
  /** pozíció a sematikus térképen (viewBox 600×420) */
  map: { x: number; y: number; label: "left" | "right" | "top" | "bottom" };
  base?: boolean;
}

export const AREAS: Area[] = [
  {
    slug: "keszthely", name: "Keszthely", inTown: "Keszthelyen", base: true,
    text: "Keszthely a kiindulópontom. Kertvárosi családi házak, belvárosi udvarok és társasházak közös kertjei egyaránt akadnak itt – a rendszeres fűnyírástól a teljes, egész éves kertfenntartásig.",
    typical: ["rendszeres-kertfenntartas", "funyiras-gyepapolas", "sovenyvagas-metszes"],
    map: { x: 190, y: 172, label: "left" },
  },
  {
    slug: "heviz", name: "Hévíz", inTown: "Hévízen",
    text: "Hévízen sok az apartmanház, a panzió és a kiadó nyaraló, ahol a kert a vendég első benyomásához tartozik. Itt jellemzően a kiszámítható, rendszeres gondozás és a szezon előtti rendbetétel a fontos.",
    typical: ["rendszeres-kertfenntartas", "kerti-takaritas-rendbetetel", "gyommentesites-agyasgondozas"],
    map: { x: 82, y: 106, label: "top" },
  },
  {
    slug: "gyenesdias", name: "Gyenesdiás", inTown: "Gyenesdiáson",
    text: "Gyenesdiáson a családi házak és a nyaralók kertjei gyakran lejtős, a Keszthelyi-hegység felé emelkedő telken fekszenek. A sövények, a rézsűk és a nehezebben nyírható gyepfelületek itt külön figyelmet kérnek.",
    typical: ["sovenyvagas-metszes", "funyiras-gyepapolas", "rendszeres-kertfenntartas"],
    map: { x: 300, y: 172, label: "top" },
  },
  {
    slug: "vonyarcvashegy", name: "Vonyarcvashegy", inTown: "Vonyarcvashegyen",
    text: "Vonyarcvashegyen sok a hétvégi ház és a nyaraló, amelynek gazdája csak időnként tud lejönni. Két látogatás között a kert gyorsan elvadul – itt jellemzően a szezonális rendbetétel és a távollétben is működő rendszeres gondozás segít a legtöbbet.",
    typical: ["rendszeres-kertfenntartas", "kerti-takaritas-rendbetetel", "funyiras-gyepapolas"],
    map: { x: 392, y: 208, label: "top" },
  },
  {
    slug: "balatongyorok", name: "Balatongyörök", inTown: "Balatongyörökön",
    text: "Balatongyörökön a panorámás, lejtős telkeken a kilátást gyakran épp a túlnőtt sövény vagy bokor takarja el. A visszavágás, a metszés és a kert szezon eleji rendbetétele itt különösen sokat számít.",
    typical: ["sovenyvagas-metszes", "kerti-takaritas-rendbetetel", "ultetes-kertepites"],
    map: { x: 498, y: 214, label: "bottom" },
  },
];

export const AREA_NAMES = AREAS.map((a) => a.name);
