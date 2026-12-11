import type { StaticImageData } from "next/image";
import diszfuvek from "@/assets/diszfuvek.jpg";
import eveloOsveny from "@/assets/evelo-osveny.jpg";
import evelokTerasz from "@/assets/evelok-terasz.jpg";
import agyasModernHaz from "@/assets/agyas-modern-haz.jpg";
import hortenzia from "@/assets/hortenzia.jpg";
import pazsitSzegely from "@/assets/pazsit-szegely.jpg";
import pazsitTerasz from "@/assets/pazsit-terasz.jpg";
import teliTerulet from "@/assets/teli-terulet.jpg";

/**
 * A szolgáltatások tartalma – Szilvia 2026. decemberi listája és leírásai alapján.
 *
 * Két fő csoport:
 *   „fenntartas” – Zöldterület-kezelés és kertfenntartás (hat kiemelt szolgáltatás + a rendszeres kertfenntartás)
 *   „epites”     – Kertépítés (külön menüpont)
 *
 * Szerkesztési szabályok:
 *  - a szöveg többes szám első személyű („vállaljuk”, „elvégezzük”), nem egyes szám első személyű;
 *  - a `summary` Szilvia saját megfogalmazása, lehetőleg változatlanul;
 *  - ár, határidő, garancia csak akkor szerepelhet, ha Szilvia megadta;
 *  - a képek HANGULATKÉPEK (illusztrációk), nem saját munkák fotói – referenciaként nem használhatók.
 */
export interface Service {
  slug: string;
  group: "fenntartas" | "epites";
  /** megjelenik-e a főoldal hat csempéje között */
  tile: boolean;
  name: string;
  /** rövid felirat a főoldali csempén */
  short: string;
  /** Szilvia leírása a szolgáltatásról */
  summary: string;
  metaTitle: string;
  metaDescription: string;
  h1: string;
  included: string[];
  season: string;
  goodToKnow: string[];
  faq: { q: string; a: string }[];
  related: string[];
  image: StaticImageData;
  imageAlt: string;
}

export const GROUPS = {
  fenntartas: { name: "Zöldterület-kezelés és kertfenntartás", lead: "Fűnyírástól a metszésig: a kert és a zöldterület rendszeres vagy alkalmi gondozása." },
  epites: { name: "Kertépítés", lead: "Új kert, új ágyás, füvesítés: a terület előkészítésétől a növények beszerzéséig és ültetéséig." },
} as const;

export const SERVICES: Service[] = [
  {
    slug: "funyiras",
    group: "fenntartas",
    tile: true,
    name: "Fűnyírás és traktoros fűnyírás",
    short: "Fűnyírás, traktoros fűnyírás",
    summary: "Családi kertek és nyaralók alkalmi vagy rendszeres fűnyírása. Nagyobb, egybefüggő gyepfelületek nyírása fűnyíró traktorral, akár társasházak és cégek részére is.",
    metaTitle: "Fűnyírás Keszthely és környéke – traktoros fűnyírás is",
    metaDescription: "Fűnyírás Keszthelyen és a Balaton nyugati partján: családi kertek, nyaralók alkalmi vagy rendszeres nyírása, nagyobb területek fűnyíró traktorral. Hívjon!",
    h1: "Fűnyírás és traktoros fűnyírás Keszthelyen és környékén",
    included: ["Fűnyírás alkalmanként vagy rendszeresen", "Nagyobb területek nyírása fűnyíró traktorral", "Gyepszegély nyírása", "A nyesedék összegyűjtése, igény szerint elszállítása", "Társasházak és cégek zöldterületeinek nyírása"],
    season: "A fű a Balaton környékén jellemzően áprilistól októberig nő erősen. Fő szezonban a legtöbb gyepnek az egy-két hetenkénti nyírás tesz jót.",
    goodToKnow: ["Egyetlen alkalomra is hívhat, rendszeres megállapodás nélkül.", "Nagyobb, egybefüggő területre a fűnyíró traktor a gyorsabb és gazdaságosabb megoldás."],
    faq: [
      { q: "Milyen gyakran érdemes füvet nyírni?", a: "Fő szezonban egy-két hetente. Nyári hőségben ritkábban és magasabbra érdemes vágni, hogy a gyep ne égjen ki. A kertjéhez illő ritmust a helyszínen beszéljük meg." },
      { q: "Mekkora területet vállalnak?", a: "Kis családi kertektől a nagyobb, egybefüggő gyepfelületekig – ez utóbbiakat fűnyíró traktorral nyírjuk, társasházaknak és cégeknek is." },
    ],
    related: ["gyepszelloztetes-gyepfelujitas", "fukaszalas-terulettisztitas", "rendszeres-kertfenntartas"],
    image: pazsitTerasz,
    imageAlt: "Frissen nyírt pázsit egy terasz előtt (illusztráció)",
  },
  {
    slug: "sovenynyiras",
    group: "fenntartas",
    tile: true,
    name: "Sövénynyírás és formázás",
    short: "Sövénynyírás, formázás",
    summary: "A sövény oldalainak és tetejének nyírása, magasságának igazítása, formájának megőrzése. Igény szerint a nyesedék összegyűjtése és elszállítása.",
    metaTitle: "Sövénynyírás Keszthely és környéke – sövényvágás, formázás",
    metaDescription: "Sövénynyírás és formázás Keszthelyen és a Balaton nyugati partján: oldalak és tető nyírása, magasság igazítása, a nyesedék elszállítása. Hívjon!",
    h1: "Sövénynyírás és formázás Keszthelyen és környékén",
    included: ["A sövény oldalainak és tetejének nyírása", "A magasság igazítása", "A forma megőrzése, formára nyírás", "A nyesedék összegyűjtése és elszállítása igény szerint"],
    season: "A lombhullató sövényeket jellemzően tél végén lehet erősebben visszavágni, nyáron pedig formára nyírni; az örökzöldeket késő tavasszal és nyár végén érdemes igazítani.",
    goodToKnow: ["A rendszeresen nyírt sövény alul is tömött marad; a ritkán vágott felkopaszodik.", "Fészkelési időszakban a sűrű sövényeknél a madarakra is figyelünk."],
    faq: [
      { q: "Mikor érdemes sövényt nyírni?", a: "A növény fajtájától függ. A helyszíni megtekintéskor megmondjuk, az Ön sövényéhez mikor a legjobb hozzányúlni." },
      { q: "Elviszik a levágott ágakat?", a: "Igen, a nyesedéket összegyűjtjük, és igény szerint elszállítjuk." },
    ],
    related: ["metszes-disznovenyapolas", "funyiras", "rendszeres-kertfenntartas"],
    image: agyasModernHaz,
    imageAlt: "Formára nyírt sövény és virágzó ágyás egy ház előtt (illusztráció)",
  },
  {
    slug: "fukaszalas-terulettisztitas",
    group: "fenntartas",
    tile: true,
    name: "Fűkaszálás és területtisztítás",
    short: "Fűkaszálás, területtisztítás",
    summary: "Magasra nőtt fű kaszálása, benőtt telkek és elhanyagolt kertrészek megtisztítása. Téli terület-előkészítés.",
    metaTitle: "Fűkaszálás, területtisztítás – Keszthely és környéke",
    metaDescription: "Fűkaszálás és területtisztítás Keszthelyen és a Balaton nyugati partján: magasra nőtt fű, benőtt telkek, elhanyagolt kertrészek rendbetétele. Hívjon!",
    h1: "Fűkaszálás és területtisztítás Keszthelyen és környékén",
    included: ["Magasra nőtt fű kaszálása", "Benőtt telkek megtisztítása", "Elhanyagolt kertrészek rendbetétele", "Téli terület-előkészítés", "A zöldhulladék összegyűjtése és elszállítása"],
    season: "Benőtt területet az év nagy részében rendbe lehet tenni. A téli időszak különösen alkalmas a terület előkészítésére a tavaszi munkák előtt.",
    goodToKnow: ["Elhanyagolt területnél az első alkalom több munka; a helyszínen megnézzük, és előre megmondjuk, mire számíthat.", "Rendbetétel után a területet rendszeres nyírással könnyű szinten tartani."],
    faq: [
      { q: "Évek óta gondozatlan telket is vállalnak?", a: "Igen. Ilyenkor először a helyszínen megnézzük a területet, és annak alapján adunk ajánlatot." },
      { q: "Mi lesz a lekaszált növényzettel?", a: "Összegyűjtjük, és igény szerint elszállítjuk." },
    ],
    related: ["tavaszi-oszi-kertrendezes", "funyiras", "kertepites"],
    image: teliTerulet,
    imageAlt: "Megtisztított kertrész összegyűjtött ágakkal, háttérben a Balaton (illusztráció)",
  },
  {
    slug: "gyepszelloztetes-gyepfelujitas",
    group: "fenntartas",
    tile: true,
    name: "Gyepszellőztetés és gyepfelújítás",
    short: "Gyepszellőztetés, gyepfelújítás",
    summary: "Gépi gyepszellőztetés, ritkás foltok felülvetése és tápanyag-utánpótlás.",
    metaTitle: "Gyepszellőztetés, gyepfelújítás – Keszthely és környéke",
    metaDescription: "Gépi gyepszellőztetés, felülvetés és tápanyag-utánpótlás Keszthelyen és a Balaton nyugati partján. Mohás, ritkuló gyepből újra sűrű pázsit. Hívjon!",
    h1: "Gyepszellőztetés és gyepfelújítás Keszthelyen és környékén",
    included: ["Gépi gyepszellőztetés", "Ritkás foltok felülvetése", "Tápanyag-utánpótlás", "Gyepfelújítás"],
    season: "A gyepszellőztetés ideje a tavasz és a kora ősz, amikor a gyep gyorsan regenerálódik. A felülvetés és a tápanyag-utánpótlás ehhez igazodik.",
    goodToKnow: ["A letömörödött, filcesedett gyep nem kap levegőt; a szellőztetés eltávolítja a mohát és az elhalt fűrészeket.", "Szellőztetés után a gyep néhány hétig ritkábbnak tűnik, utána sűrűbben nő vissza."],
    faq: [
      { q: "Honnan látszik, hogy a gyepnek szellőztetés kell?", a: "Ha mohás, sárgul, ritkul, vagy a víz megáll rajta. A helyszínen megnézzük, és megmondjuk, mire van szükség." },
      { q: "A foltokban kikopott gyep javítható?", a: "Igen: a ritkás foltokat felülvetjük, és tápanyag-utánpótlással segítjük a megerősödést." },
    ],
    related: ["funyiras", "kertepites", "rendszeres-kertfenntartas"],
    image: pazsitSzegely,
    imageAlt: "Sűrű, zöld pázsit virágágyás mellett (illusztráció)",
  },
  {
    slug: "metszes-disznovenyapolas",
    group: "fenntartas",
    tile: true,
    name: "Metszés és dísznövényápolás",
    short: "Metszés, dísznövényápolás",
    summary: "Virágzó cserjék és kisebb díszfák metszése, évelők és díszfüvek visszavágása, meglévő ágyások gondozása.",
    metaTitle: "Metszés, dísznövényápolás – Keszthely és környéke",
    metaDescription: "Virágzó cserjék és kisebb díszfák metszése, évelők és díszfüvek visszavágása, ágyások gondozása Keszthelyen és a Balaton nyugati partján. Hívjon!",
    h1: "Metszés és dísznövényápolás Keszthelyen és környékén",
    included: ["Virágzó cserjék metszése", "Kisebb díszfák metszése", "Évelők és díszfüvek visszavágása", "Meglévő ágyások gondozása, kézi gyomlálás", "Mulcsozás"],
    season: "A legtöbb cserje fő metszési ideje a tél vége és a kora tavasz; az évelőket és a díszfüveket jellemzően tavasz elején vágjuk vissza.",
    goodToKnow: ["Nem minden növényt kell ugyanakkor metszeni: a fajtának megfelelő időben és módon dolgozunk.", "Nagy fák kivágását és magasban végzett, speciális felszerelést igénylő munkát nem vállalunk."],
    faq: [
      { q: "Mikor kell visszavágni a díszfüveket és az évelőket?", a: "Jellemzően tél végén, tavasz elején, az új hajtások megjelenése előtt." },
      { q: "A meglévő ágyásokat rendszeresen is gondozzák?", a: "Igen, az ágyások gondozása a rendszeres kertfenntartás része is lehet." },
    ],
    related: ["sovenynyiras", "tavaszi-oszi-kertrendezes", "kertepites"],
    image: evelokTerasz,
    imageAlt: "Virágzó évelőágyás kasvirággal és díszfüvekkel (illusztráció)",
  },
  {
    slug: "tavaszi-oszi-kertrendezes",
    group: "fenntartas",
    tile: true,
    name: "Tavaszi és őszi kertrendezés",
    short: "Tavaszi és őszi kertrendezés",
    summary: "Tavaszi kertnyitás, őszi lombgyűjtés, lehullott ágak és zöldhulladék összegyűjtése.",
    metaTitle: "Tavaszi és őszi kertrendezés, lombgyűjtés – Keszthely",
    metaDescription: "Tavaszi kertnyitás, őszi lombgyűjtés, lehullott ágak és zöldhulladék összegyűjtése és elszállítása Keszthelyen és a Balaton nyugati partján. Hívjon!",
    h1: "Tavaszi és őszi kertrendezés Keszthelyen és környékén",
    included: ["Tavaszi kertnyitás", "Őszi lombgyűjtés, kertzárás", "Lehullott ágak összegyűjtése", "Zöldhulladék összegyűjtése és elszállítása"],
    season: "A kertnyitás ideje a tavasz eleje, a lombgyűjtésé és a kertzárásé az ősz és a tél eleje.",
    goodToKnow: ["A gyepen hagyott vastag lombréteg alatt a fű befullad, ezért érdemes időben összegyűjteni.", "A zöldhulladék nem marad Önnél: összegyűjtjük és elszállítjuk."],
    faq: [
      { q: "Mit jelent a kertnyitás?", a: "Tavasszal megtisztítjuk a kertet a téli maradványoktól, elvégezzük az időszerű visszavágásokat, és előkészítjük az ágyásokat a szezonra." },
      { q: "Nyaralóhoz is vállalnak szezonális rendbetételt?", a: "Igen. A részleteket – például a kertbe jutást – előre megbeszéljük." },
    ],
    related: ["fukaszalas-terulettisztitas", "metszes-disznovenyapolas", "rendszeres-kertfenntartas"],
    image: eveloOsveny,
    imageAlt: "Rendezett kerti ösvény virágzó évelők között (illusztráció)",
  },
  {
    slug: "rendszeres-kertfenntartas",
    group: "fenntartas",
    tile: false,
    name: "Rendszeres kertfenntartás",
    short: "Rendszeres kertfenntartás",
    summary: "Megbeszélt rendszerességgel visszatérő kertgondozás: fűnyírás, sövény, növényápolás és szezonális munkák egy megállapodásban, a kertre szabva.",
    metaTitle: "Kertfenntartás Keszthely – rendszeres kertgondozás egész évben",
    metaDescription: "Rendszeres kertfenntartás Keszthelyen, Hévízen és a Balaton nyugati partján: kertgondozási megállapodás, szezonális fenntartás, egyedi csomag. Hívjon!",
    h1: "Rendszeres kertfenntartás Keszthelyen és környékén",
    included: ["Rendszeres kertgondozási megállapodás", "Szezonális fenntartás", "Egyedi kertfenntartási csomag", "Egyszeri munkák"],
    season: "Az első alkalom jellemzően egy alaposabb rendbetétel. Utána a megbeszélt ritmusban jövünk, és a munkát mindig az évszakhoz igazítjuk.",
    goodToKnow: ["A gyakoriságot és a tartalmat a kert mérete és az Ön igényei alapján állítjuk össze.", "Kezdheti egyetlen egyszeri munkával is."],
    faq: [
      { q: "Milyen gyakran jönnek?", a: "Megbeszélés szerint. Fő szezonban a legtöbb kertnek a heti vagy kétheti alkalom elég, télen ritkábban van teendő." },
      { q: "Mi van, ha nem vagyunk otthon vagy a nyaralóban?", a: "A részleteket – például a kertbe jutást – előre megbeszéljük, így a kert távollétében is rendben marad." },
    ],
    related: ["funyiras", "sovenynyiras", "tavaszi-oszi-kertrendezes"],
    image: hortenzia,
    imageAlt: "Gondozott ágyás hortenziával, kasvirággal és levendulával (illusztráció)",
  },
  {
    slug: "kertepites",
    group: "epites",
    tile: false,
    name: "Kertépítés és növényültetés",
    short: "Kertépítés, növényültetés",
    summary: "Tereprendezés, terület-előkészítés, füvesítés, növényágyások kialakítása, dísznövények beszerzése és ültetése, sövénytelepítés.",
    metaTitle: "Kertépítés Keszthely és környéke – füvesítés, növényültetés",
    metaDescription: "Kertépítés Keszthelyen és a Balaton nyugati partján: tereprendezés, füvesítés, ágyások kialakítása, dísznövények beszerzése és ültetése, sövénytelepítés.",
    h1: "Kertépítés és növényültetés Keszthelyen és környékén",
    included: [
      "Tereprendezés és terület-előkészítés",
      "Füvesítés",
      "Meglévő és új növényágyások kialakítása",
      "Díszfák, díszcserjék, örökzöldek és évelő növények beszerzése és ültetése",
      "Virágültetés",
      "Sövénytelepítés",
      "Kerti dekoráció elhelyezése",
    ],
    season: "A legtöbb cserjét és évelőt tavasszal vagy ősszel a legjobb ültetni, amikor a talaj nyirkos és nincs hőség. A füvesítés ideje szintén a tavasz és a kora ősz.",
    goodToKnow: ["A dísznövényeket kedvezményes áron szerezzük be, így az ültetés és a beszerzés egy kézben van.", "A növényeket a hely adottságaihoz – napos vagy árnyékos fekvés, talaj – választjuk."],
    faq: [
      { q: "A növényeket is Önök szerzik be?", a: "Igen. A dísznövényeket kedvezményesen szerezzük be, és el is ültetjük őket." },
      { q: "Mikor a legjobb ültetni és füvesíteni?", a: "Tavasszal és ősszel. Nyáron is lehet, de akkor az első hetekben sokkal több locsolásra van szükség." },
      { q: "A beültetett kertet később gondozni is tudják?", a: "Igen, a kertfenntartás és a növényápolás is a szolgáltatásaink közé tartozik." },
    ],
    related: ["gyepszelloztetes-gyepfelujitas", "metszes-disznovenyapolas", "rendszeres-kertfenntartas"],
    image: diszfuvek,
    imageAlt: "Frissen beültetett évelő- és díszfűágyás egy ház mellett (illusztráció)",
  },
];

export const TILES = SERVICES.filter((s) => s.tile);
export const serviceBySlug = (slug: string) => SERVICES.find((s) => s.slug === slug);
export const serviceHref = (slug: string) => (slug === "kertepites" ? "/kertepites" : `/szolgaltatasok/${slug}`);
