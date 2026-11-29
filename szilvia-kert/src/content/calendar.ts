/**
 * Kerti naptár: mi időszerű az adott hónapban. A főoldal ebből mutatja az aktuális hónap teendőit,
 * így az oldal egész évben más és más, mindig aktuális ajánlattal fogadja a látogatót.
 * A `service` a kapcsolódó szolgáltatásoldal slugja.
 */
export interface MonthEntry {
  name: string;
  /** „Novemberben” – ragozott alak a mondatokhoz */
  inMonth: string;
  headline: string;
  tasks: { label: string; service: string }[];
}

export const CALENDAR: MonthEntry[] = [
  { name: "Január", inMonth: "Januárban", headline: "A kert pihen – most érdemes megtervezni az évet.", tasks: [
    { label: "Éves kertfenntartás megbeszélése", service: "rendszeres-kertfenntartas" },
    { label: "Fagymentes napokon metszés", service: "sovenyvagas-metszes" },
    { label: "Tavaszi ültetés megtervezése", service: "ultetes-kertepites" },
  ] },
  { name: "Február", inMonth: "Februárban", headline: "Tél vége: a metszés ideje, mielőtt megindul a rügyfakadás.", tasks: [
    { label: "Sövények és bokrok metszése", service: "sovenyvagas-metszes" },
    { label: "Kertnyitás időpontjának lefoglalása", service: "kerti-takaritas-rendbetetel" },
    { label: "Szezonra szóló megállapodás", service: "rendszeres-kertfenntartas" },
  ] },
  { name: "Március", inMonth: "Márciusban", headline: "Kertnyitás: most dől el, milyen lesz a szezon.", tasks: [
    { label: "Kertnyitás, téli maradványok eltakarítása", service: "kerti-takaritas-rendbetetel" },
    { label: "Gyepszellőztetés", service: "funyiras-gyepapolas" },
    { label: "Ágyások kitisztítása, mulcsozás", service: "gyommentesites-agyasgondozas" },
  ] },
  { name: "Április", inMonth: "Áprilisban", headline: "Megindul a fű és a gyom – jó most kézbe venni.", tasks: [
    { label: "Az első fűnyírások", service: "funyiras-gyepapolas" },
    { label: "Tavaszi gyomlálás", service: "gyommentesites-agyasgondozas" },
    { label: "Cserjék és évelők ültetése", service: "ultetes-kertepites" },
  ] },
  { name: "Május", inMonth: "Májusban", headline: "A fagyok után jöhetnek a virágok.", tasks: [
    { label: "Egynyári virágok ültetése", service: "ultetes-kertepites" },
    { label: "Rendszeres fűnyírás", service: "funyiras-gyepapolas" },
    { label: "Sövény első nyírása", service: "sovenyvagas-metszes" },
  ] },
  { name: "Június", inMonth: "Júniusban", headline: "Minden nő – a rendszeresség most a legtöbbet érő.", tasks: [
    { label: "Heti-kétheti fűnyírás", service: "funyiras-gyepapolas" },
    { label: "Sövény formára nyírása", service: "sovenyvagas-metszes" },
    { label: "Gyomlálás az ágyásokban", service: "gyommentesites-agyasgondozas" },
  ] },
  { name: "Július", inMonth: "Júliusban", headline: "Hőség: kíméletes nyírás, rendezett ágyások.", tasks: [
    { label: "Fűnyírás magasabb vágással", service: "funyiras-gyepapolas" },
    { label: "Elnyílt virágok, ágyások gondozása", service: "gyommentesites-agyasgondozas" },
    { label: "Kert rendben tartása, amíg nyaral", service: "rendszeres-kertfenntartas" },
  ] },
  { name: "Augusztus", inMonth: "Augusztusban", headline: "Nyár vége: igazítás és szinten tartás.", tasks: [
    { label: "Örökzöld sövények nyírása", service: "sovenyvagas-metszes" },
    { label: "Fűnyírás és szegélyek", service: "funyiras-gyepapolas" },
    { label: "Vendégek előtti kerti takarítás", service: "kerti-takaritas-rendbetetel" },
  ] },
  { name: "Szeptember", inMonth: "Szeptemberben", headline: "A második tavasz: a gyep és az ültetés ideje.", tasks: [
    { label: "Őszi gyepszellőztetés", service: "funyiras-gyepapolas" },
    { label: "Cserjék, évelők őszi ültetése", service: "ultetes-kertepites" },
    { label: "Nyár végi visszavágás", service: "sovenyvagas-metszes" },
  ] },
  { name: "Október", inMonth: "Októberben", headline: "Hullik a lomb – ne hagyja a gyepen.", tasks: [
    { label: "Lombgyűjtés és elszállítás", service: "kerti-takaritas-rendbetetel" },
    { label: "Évelők visszavágása", service: "sovenyvagas-metszes" },
    { label: "Az utolsó fűnyírások", service: "funyiras-gyepapolas" },
  ] },
  { name: "November", inMonth: "Novemberben", headline: "Kertzárás: így indul majd jól a tavasz.", tasks: [
    { label: "Lombgyűjtés és elszállítás", service: "kerti-takaritas-rendbetetel" },
    { label: "Kertzárás, felkészítés a télre", service: "kerti-takaritas-rendbetetel" },
    { label: "Jövő évi fenntartás megbeszélése", service: "rendszeres-kertfenntartas" },
  ] },
  { name: "December", inMonth: "Decemberben", headline: "Csendes hónap – jó idő előre gondolkodni.", tasks: [
    { label: "Elmaradt lombgyűjtés, kertzárás", service: "kerti-takaritas-rendbetetel" },
    { label: "Jövő évi fenntartás megbeszélése", service: "rendszeres-kertfenntartas" },
    { label: "Tavaszi átalakítás megtervezése", service: "ultetes-kertepites" },
  ] },
];

/** Az aktuális hónap indexe (0–11) magyar idő szerint. */
export function currentMonthIndex(now = new Date()): number {
  return Number(new Intl.DateTimeFormat("en-US", { timeZone: "Europe/Budapest", month: "numeric" }).format(now)) - 1;
}
