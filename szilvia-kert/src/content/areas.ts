/**
 * Szolgáltatási terület: Keszthely kb. 30 km-es körzete (SERVICE_RADIUS_KM). Az alábbi települések a kiemeltek. A lista NEM végleges: Szilvia megerősítése után bővíthető vagy szűkíthető.
 * Új település: egy új elem ide (a térképre a `map` koordinátával kerül fel).
 *
 * Tudatos döntés: nincs településenként külön, egymást másoló „SEO-oldal”. Egy tartalmas oldal van
 * (/szolgaltatasi-terulet), településenként saját szakasszal. A szövegek többes szám első személyűek. Külön oldal akkor indokolt, ha lesz
 * hozzá valódi helyi tartalom (referenciafotók, helyi munkák) – lásd docs/DONTESEK.md.
 */
export interface Area {
  slug: string;
  name: string;
  /** „Keszthelyen”, „Hévízen” */
  inTown: string;
  text: string;
  typical: string[];
  /** földrajzi hely a méretarányos térképen + a felirat eltolása a ponttól [dx, dy, igazítás, a tóra kerül-e] */
  map: { lat: number; lon: number; label: [number, number, "start" | "middle" | "end", boolean?] };
  base?: boolean;
}

/** Szilvia Keszthely kb. ekkora körzetében vállal munkát (km). */
export const SERVICE_RADIUS_KM = 30;

export const AREAS: Area[] = [
  {
    slug: "keszthely", name: "Keszthely", inTown: "Keszthelyen", base: true,
    text: "Keszthely a kiindulópontunk. Kertvárosi családi házak, belvárosi udvarok és társasházak közös kertjei egyaránt akadnak itt – az alkalmi fűnyírástól az egész éves kertfenntartásig.",
    typical: ["rendszeres-kertfenntartas", "funyiras", "sovenynyiras"],
    map: { lat: 46.768, lon: 17.243, label: [-22, 7, "end"] },
  },
  {
    slug: "heviz", name: "Hévíz", inTown: "Hévízen",
    text: "Hévízen sok az apartmanház, a panzió és a kiadó nyaraló, ahol a kert a vendég első benyomásához tartozik. Itt jellemzően a kiszámítható, rendszeres gondozás és a szezon előtti rendbetétel a fontos.",
    typical: ["rendszeres-kertfenntartas", "tavaszi-oszi-kertrendezes", "metszes-disznovenyapolas"],
    map: { lat: 46.79, lon: 17.189, label: [-10, 6, "end"] },
  },
  {
    slug: "gyenesdias", name: "Gyenesdiás", inTown: "Gyenesdiáson",
    text: "Gyenesdiáson a családi házak és a nyaralók kertjei gyakran lejtős, a Keszthelyi-hegység felé emelkedő telken fekszenek. A sövények, a rézsűk és a nehezebben nyírható gyepfelületek itt külön figyelmet kérnek.",
    typical: ["sovenynyiras", "funyiras", "rendszeres-kertfenntartas"],
    map: { lat: 46.771, lon: 17.287, label: [-8, -12, "middle"] },
  },
  {
    slug: "vonyarcvashegy", name: "Vonyarcvashegy", inTown: "Vonyarcvashegyen",
    text: "Vonyarcvashegyen sok a hétvégi ház és a nyaraló, amelynek gazdája csak időnként tud lejönni. Két látogatás között a kert gyorsan elvadul – itt jellemzően a szezonális rendbetétel és a távollétben is működő rendszeres gondozás segít a legtöbbet.",
    typical: ["rendszeres-kertfenntartas", "tavaszi-oszi-kertrendezes", "fukaszalas-terulettisztitas"],
    map: { lat: 46.76, lon: 17.312, label: [-8, 29, "start", true] },
  },
  {
    slug: "balatongyorok", name: "Balatongyörök", inTown: "Balatongyörökön",
    text: "Balatongyörökön a panorámás, lejtős telkeken a kilátást gyakran épp a túlnőtt sövény vagy bokor takarja el. A visszavágás, a metszés és a kert szezon eleji rendbetétele itt különösen sokat számít.",
    typical: ["sovenynyiras", "metszes-disznovenyapolas", "kertepites"],
    map: { lat: 46.76, lon: 17.352, label: [4, -12, "start"] },
  },
];

export const AREA_NAMES = AREAS.map((a) => a.name);
