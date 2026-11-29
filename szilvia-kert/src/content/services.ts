import type { QuoteServiceId } from "@/lib/quote";

/**
 * A szolgáltatások tartalma. Minden szolgáltatás saját oldalt kap (/szolgaltatasok/[slug]);
 * a főoldal és az áttekintő oldal ugyanebből a forrásból dolgozik.
 *
 * Szerkesztési elv: a szöveg az ügyfél helyzetéből indul („mi a gond?”), és csak olyat állít,
 * amit a vállalkozás ténylegesen vállal. Ár, határidő, garancia nem szerepel, amíg Szilvia meg nem erősíti.
 */
export interface Service {
  slug: string;
  /** az ajánlatkérő űrlap megfelelő opciója – a „Kérek ajánlatot” gomb előre kijelöli */
  quoteId: QuoteServiceId;
  name: string;
  /** a látogató helyzete kérdésként – ez a főoldali lista címe */
  situation: string;
  /** egymondatos válasz a helyzetre */
  answer: string;
  metaTitle: string;
  metaDescription: string;
  h1: string;
  lead: string;
  problems: { title: string; text: string }[];
  included: { title: string; text: string }[];
  season: { title: string; text: string };
  goodToKnow: string[];
  faq: { q: string; a: string }[];
  related: string[];
}

export const SERVICES: Service[] = [
  {
    slug: "funyiras-gyepapolas",
    quoteId: "gyepapolas",
    name: "Fűnyírás és gyepápolás",
    situation: "Megint térdig ér a fű?",
    answer: "Lenyírom, a szegélyeket rendbe teszem, a nyesedéket összegyűjtöm – egyszer vagy egész szezonban.",
    metaTitle: "Fűnyírás Keszthely és környéke – gyepápolás, gyepszellőztetés",
    metaDescription: "Fűnyírás, szegélynyírás és gyepszellőztetés Keszthelyen, Hévízen, Gyenesdiáson és a környéken. Egyszeri alkalomra vagy egész szezonra. Kérjen ajánlatot fotóval.",
    h1: "Fűnyírás és gyepápolás Keszthelyen és környékén",
    lead: "Fűnyírás, szegélynyírás és gyepszellőztetés alkalmanként vagy megbeszélt rendszerességgel, hogy a gyep ne a hétvégéjét vigye el.",
    problems: [
      { title: "Nincs rá ideje vagy gépe", text: "A fű a szezonban nem vár. Ha a nyírás hétről hétre csúszik, átveszem: megbeszélt napokon jövök, Önnek nem kell vele foglalkoznia." },
      { title: "A nyaralónál benőtt minden", text: "Ha ritkán jár le, a gyep két látogatás között elvadul. A magasra nőtt füvet is levágom, utána már könnyű szinten tartani." },
      { title: "Mohás, ritkuló, sárguló a gyep", text: "A letömörödött, filcesedett gyep nem kap levegőt. A gyepszellőztetés eltávolítja a mohát és az elhalt fűrészeket, hogy a fű újra megerősödhessen." },
      { title: "A szélek mindig kócosak maradnak", text: "A járda, az ágyások és a kerítés mentén a fűnyíró nem ér oda. A szegélynyírástól lesz a frissen nyírt gyep igazán rendezett." },
    ],
    included: [
      { title: "Fűnyírás", text: "A gyep állapotához és az időjáráshoz igazított vágásmagassággal." },
      { title: "Gyepszegély nyírása", text: "Járdák, ágyások, fák és kerítés mentén." },
      { title: "Gyepszellőztetés", text: "A moha és a filcréteg eltávolítása tavasszal vagy kora ősszel." },
      { title: "A gyep karbantartása", text: "A szezon közben felmerülő gyepápolási teendők, megbeszélés szerint." },
      { title: "A nyesedék összegyűjtése", text: "A levágott füvet összegyűjtöm, kérésre el is szállítom." },
    ],
    season: {
      title: "Mikor aktuális?",
      text: "A fű a Balaton környékén jellemzően áprilistól októberig nő erősen. A gyepszellőztetés ideje a tavasz és a kora ősz, amikor a gyep gyorsan regenerálódik.",
    },
    goodToKnow: [
      "Egyetlen alkalomra is hívhat, nem kell rendszeres megállapodást kötnie.",
      "Nagyon magasra nőtt fűnél előfordul, hogy két menetben érdemes vágni – ezt a fotók alapján előre jelzem.",
    ],
    faq: [
      { q: "Milyen gyakran érdemes füvet nyírni?", a: "Fő szezonban a legtöbb gyepnek az egy-két hetenkénti nyírás tesz jót. Nyári hőségben ritkábban és magasabbra érdemes vágni, hogy a gyep ne égjen ki. A kertjéhez illő ritmust együtt beszéljük meg." },
      { q: "Mi lesz a levágott fűvel?", a: "Összegyűjtöm, és ha kéri, elszállítom. Ha van komposztálója, oda is kerülhet." },
      { q: "Elhanyagolt, magasra nőtt füvet is vállal?", a: "Igen. Ilyenkor az első alkalom több munka, ezért jó, ha küld róla fotót – így pontosabb ajánlatot tudok adni." },
    ],
    related: ["rendszeres-kertfenntartas", "kerti-takaritas-rendbetetel", "sovenyvagas-metszes"],
  },
  {
    slug: "sovenyvagas-metszes",
    quoteId: "soveny",
    name: "Sövényvágás és metszés",
    situation: "Kinőtte magát a sövény?",
    answer: "Visszavágom és formára igazítom a sövényt, megmetszem a bokrokat és a kisebb fákat, a nyesedéket elviszem.",
    metaTitle: "Sövényvágás Keszthely és környéke – sövénynyírás, bokrok metszése",
    metaDescription: "Sövényvágás és formázás, bokrok és kisebb fák metszése, dísznövények gondozása Keszthelyen és a Balaton nyugati partján. A nyesedéket összegyűjtöm és elszállítom.",
    h1: "Sövényvágás és metszés Keszthelyen és környékén",
    lead: "Sövényvágás és formázás, bokrok, dísznövények és kisebb fák metszése – hogy a növények ne a járdát, a kilátást és a szomszéd türelmét nőjék be.",
    problems: [
      { title: "A sövény már a járdára lóg", text: "A túlnőtt sövény elveszi a helyet és a fényt. Visszavágom a megfelelő méretre, és egyenes, tiszta vonalat adok neki." },
      { title: "Felkopaszodott, csak a teteje zöld", text: "A rendszertelenül nyírt sövény alul megritkul. A helyes formára nyírás segít, hogy az alsó részek is fényt kapjanak, és a sövény újra tömött legyen." },
      { title: "Elburjánzott bokrok, kevés virág", text: "A díszcserjék metszés nélkül elöregednek és kevesebbet virágoznak. A fajtának megfelelő időben és módon metszem őket." },
      { title: "Nem tudja, mit és mikor szabad vágni", text: "Nem minden növényt kell ugyanakkor metszeni. Megnézem, mi van a kertben, és aszerint dolgozom." },
    ],
    included: [
      { title: "Sövényvágás és formázás", text: "Lombhullató és örökzöld sövények nyírása, formára igazítása." },
      { title: "Bokrok metszése", text: "Díszcserjék ifjító és alakító metszése." },
      { title: "Dísznövények gondozása", text: "Elnyílt részek eltávolítása, igazítás, a növény igényei szerint." },
      { title: "Növények visszavágása", text: "Évelők, díszfüvek és elburjánzott növények visszavágása." },
      { title: "Kisebb fák metszése", text: "A földről vagy biztonságosan elérhető magasságig, a vállalható munkák körében." },
    ],
    season: {
      title: "Mikor aktuális?",
      text: "A lombhullató sövények és sok cserje fő metszési ideje a tél vége és a kora tavasz, a formára nyírásé a nyár. Az örökzöldeket jellemzően késő tavasszal és nyár végén érdemes igazítani. Fészkelési időszakban a sűrű sövényeknél a madarakra is figyelni kell.",
    },
    goodToKnow: [
      "Nagy fák kivágását és magasban végzett, speciális felszerelést igénylő munkát nem vállalok.",
      "Ha nem biztos benne, hogy a munka belefér-e, küldjön fotót – megírom, vállalható-e.",
    ],
    faq: [
      { q: "Mikor érdemes sövényt vágni?", a: "A növény fajtájától függ. A legtöbb lombhullató sövényt tél végén lehet erősebben visszavágni, nyáron pedig formára nyírni; az örökzöldeket késő tavasszal és nyár végén. Ha megírja vagy lefotózza, milyen sövénye van, megmondom, mikor jó hozzányúlni." },
      { q: "Milyen magas sövényt vállal?", a: "Ez a magasságtól és attól függ, mennyire lehet hozzáférni. Egy fotó alapján gyorsan el tudom dönteni, és őszintén megírom, ha a munka már nem nekem való." },
      { q: "Elviszi a levágott ágakat?", a: "Igen, a nyesedéket összegyűjtöm, és kérésre elszállítom." },
    ],
    related: ["kerti-takaritas-rendbetetel", "rendszeres-kertfenntartas", "gyommentesites-agyasgondozas"],
  },
  {
    slug: "gyommentesites-agyasgondozas",
    quoteId: "gyomlalas",
    name: "Gyommentesítés és ágyásgondozás",
    situation: "Felverte a gyom az ágyásokat?",
    answer: "Kézzel, gyökerestől kigyomlálom, rendbe teszem az ágyásokat, és mulccsal lassítom, hogy visszanőjön.",
    metaTitle: "Gyomlálás és ágyásgondozás Keszthely – kézi gyommentesítés, mulcsozás",
    metaDescription: "Kézi gyommentesítés, virágágyások gondozása és kialakítása, mulcsozás Keszthelyen és környékén. Rendezett ágyások, kevesebb visszanövő gyom. Kérjen ajánlatot.",
    h1: "Gyommentesítés és ágyásgondozás Keszthelyen és környékén",
    lead: "Kézi gyomlálás, virágágyások gondozása és kialakítása, mulcsozás – hogy az ágyásban a virág látsszon, ne a gyom.",
    problems: [
      { title: "A gyom gyorsabban nő, mint ahogy győzi", text: "Két hét kihagyás után az ágyás már nem ugyanaz. A gyomlálást kézzel végzem, a gyökerekkel együtt, mert a letépett gyom napok alatt újra kihajt." },
      { title: "Nehezére esik a hajolgatás", text: "A gyomlálás a kert legfárasztóbb munkája. Átveszem, Önnek a kert szép része marad." },
      { title: "Kiszáradó, repedezett föld", text: "A mulcsréteg megtartja a nedvességet, véd a kiszáradástól, és visszafogja a gyomok kelését – ráadásul rendezett, egységes felületet ad." },
      { title: "Összenőtt, alaktalan ágyások", text: "Újra kijelölöm az ágyás szélét, megtisztítom, és ha szeretné, új ágyást is kialakítok." },
    ],
    included: [
      { title: "Kézi gyommentesítés", text: "Ágyásokban, sövény alatt, burkolatok mentén." },
      { title: "Virágágyások gondozása", text: "Tisztítás, elnyílt virágok és elszáradt részek eltávolítása, a talaj fellazítása." },
      { title: "Kerti ágyások kialakítása", text: "Új ágyások kijelölése és előkészítése, szegély kialakítása." },
      { title: "Mulcsozás", text: "Mulcsréteg terítése ágyásokba, bokrok és fák alá." },
    ],
    season: {
      title: "Mikor aktuális?",
      text: "A gyomlálás tavasztól őszig folyamatos feladat; a legtöbbet a tavaszi első alapos gyomlálás és az azt követő mulcsozás hozza.",
    },
    goodToKnow: [
      "Gyommentes kert nincs, csak karbantartott: a gyom idővel visszatér. Mulccsal és rendszeres gondozással viszont sokkal kevesebb lesz belőle.",
    ],
    faq: [
      { q: "Meddig marad gyommentes az ágyás?", a: "Az időjárástól és a gyomok fajtájától függ. Az alapos, gyökeres gyomlálás és a mulcs hetekkel-hónapokkal hosszabbítja meg a rendezett állapotot, de a tartós megoldás a rendszeres gondozás." },
      { q: "Hogyan gyomlál?", a: "Kézzel és kéziszerszámokkal, a gyökerekkel együtt távolítom el a gyomokat." },
      { q: "Érdemes mulcsozni?", a: "A legtöbb ágyásban igen: kevesebb gyom, kevesebb locsolás, egységesebb látvány. Hogy az Ön kertjébe mi illik, azt a helyszín és a növények alapján beszéljük meg." },
    ],
    related: ["ultetes-kertepites", "rendszeres-kertfenntartas", "sovenyvagas-metszes"],
  },
  {
    slug: "kerti-takaritas-rendbetetel",
    quoteId: "takaritas",
    name: "Kerti takarítás és rendbetétel",
    situation: "Elvadult a kert, és nem tudja, hol kezdje?",
    answer: "Elhanyagolt kertet is rendbe teszek: lomb, gaz, nyesedék – összegyűjtöm és elszállítom.",
    metaTitle: "Kerti takarítás, elhanyagolt kert rendbetétele – Keszthely és környéke",
    metaDescription: "Elhanyagolt kert rendbetétele, lombgyűjtés, kertnyitás és kertzárás, zöldhulladék összegyűjtése és elszállítása Keszthelyen és a Balaton nyugati partján.",
    h1: "Kerti takarítás és elhanyagolt kertek rendbetétele",
    lead: "Lombgyűjtés, szezonális kertnyitás és kertzárás, elvadult kertek rendbetétele – a zöldhulladék összegyűjtésével és elszállításával együtt.",
    problems: [
      { title: "Évek óta nem nyúlt hozzá senki", text: "Örökölt ház, frissen vett telek, hosszú betegség után – az elhanyagolt kert ijesztő tud lenni. Lépésről lépésre visszahozom használható, átlátható állapotba." },
      { title: "Ősszel ellepi a lomb", text: "A gyepen hagyott vastag lombréteg alatt a fű befullad. Összegyűjtöm és elviszem, mielőtt kárt okozna." },
      { title: "Tavasszal nem tudja, mivel kezdje", text: "A kertnyitás egyszerre tisztítás, metszés és előkészítés. Egy alkalommal rendbe teszem a kertet a szezonra." },
      { title: "Nincs hová tenni a zöldhulladékot", text: "A munka végén nem marad kupac a kert sarkában: a zöldhulladékot összegyűjtöm és elszállítom." },
    ],
    included: [
      { title: "Elhanyagolt kert rendbetétele", text: "Gaz, elburjánzott növényzet és felgyűlt zöldhulladék eltávolítása." },
      { title: "Lombgyűjtés", text: "Gyepről, ágyásokból, burkolatokról." },
      { title: "Kerti takarítás", text: "Szezonközi és alkalmi rendrakás, például vendégek érkezése előtt." },
      { title: "Kertnyitás és kertzárás", text: "A kert felkészítése a szezonra tavasszal, és a télre ősszel." },
      { title: "Zöldhulladék összegyűjtése és elszállítása", text: "A munka során keletkező nyesedék, lomb és gaz nem marad Önnél." },
    ],
    season: {
      title: "Mikor aktuális?",
      text: "A kertnyitás ideje a tavasz eleje, a lombgyűjtésé és a kertzárásé az ősz és a tél eleje. Elhanyagolt kertet az év nagy részében rendbe lehet tenni.",
    },
    goodToKnow: [
      "Elvadult kertnél a fotók sokat segítenek: látom belőlük, mennyi a munka és mennyi a hulladék.",
      "Nagy fák kivágása nem tartozik a vállalt munkák közé.",
    ],
    faq: [
      { q: "Mit jelent a kertnyitás és a kertzárás?", a: "Kertnyitáskor tavasszal megtisztítom a kertet a téli maradványoktól, elvégzem az időszerű metszést és előkészítem az ágyásokat. Kertzáráskor ősszel összegyűjtöm a lombot, visszavágom, amit kell, és felkészítem a kertet a télre." },
      { q: "Mennyi idő rendbe tenni egy elhanyagolt kertet?", a: "A kert méretétől és állapotától függ: van, ami egy nap alatt elkészül, nagyobb, benőtt kertnél több alkalom kell. Fotók alapján előre megmondom, mire számíthat." },
      { q: "Utána rendszeresen is tudja gondozni?", a: "Igen. Sokan egy alapos rendbetétel után kérnek rendszeres fenntartást, hogy a kert ne csússzon vissza." },
    ],
    related: ["rendszeres-kertfenntartas", "funyiras-gyepapolas", "sovenyvagas-metszes"],
  },
  {
    slug: "ultetes-kertepites",
    quoteId: "ultetes",
    name: "Ültetés és kisebb kertépítés",
    situation: "Új ágyást, több virágot szeretne?",
    answer: "Virágot és növényt ültetek, ágyást alakítok ki, kisebb kertépítési és tereprendezési munkákat is vállalok.",
    metaTitle: "Virágültetés, növényültetés, kisebb kertépítés – Keszthely és környéke",
    metaDescription: "Virág- és növényültetés, virágágyások kialakítása, kisebb kertépítés és tereprendezés, kerti dekoráció elhelyezése Keszthelyen és a Balaton nyugati partján.",
    h1: "Ültetés és kisebb kertépítés Keszthelyen és környékén",
    lead: "Virág- és növényültetés, új ágyások kialakítása, kisebb kertépítési és tereprendezési munkák – ha a kert nemcsak rendezett, hanem szebb is lehetne.",
    problems: [
      { title: "Üres, kopár a kert egy része", text: "Egy jól elhelyezett ágyás vagy néhány cserje az egész kert hangulatát megváltoztatja. Kialakítom az ágyást, és beültetem." },
      { title: "Megvette a növényeket, de nincs, aki elültesse", text: "A megfelelő ültetőgödör, mélység és beöntözés sokat számít abban, hogy a növény megered-e. Szakszerűen elültetem őket." },
      { title: "Egyenetlen, gödrös terület", text: "Kisebb tereprendezéssel a felület újra használható és nyírható lesz." },
      { title: "Szeretne szezonális színt a bejárathoz", text: "Egynyári virágok, kaspók, kerti dekoráció elhelyezése – apró munka, nagy változás." },
    ],
    included: [
      { title: "Virágültetés", text: "Egynyári és évelő virágok ültetése ágyásba, edénybe." },
      { title: "Növényültetés", text: "Cserjék, sövénynövények és más dísznövények ültetése." },
      { title: "Virágágyások kialakítása", text: "Az ágyás kijelölése, a talaj előkészítése, beültetés." },
      { title: "Kisebb kertépítési munkák", text: "Kisebb léptékű átalakítások, megbeszélés szerint." },
      { title: "Kisebb tereprendezés", text: "Egyenetlenségek elsimítása, föld terítése kézi munkával." },
      { title: "Kerti dekoráció elhelyezése", text: "Kaspók, díszek, kisebb kerti elemek elhelyezése." },
    ],
    season: {
      title: "Mikor aktuális?",
      text: "A legtöbb cserjét és évelőt tavasszal vagy ősszel a legjobb ültetni, amikor a talaj nyirkos és nincs hőség. Az egynyári virágok ideje a tavaszi fagyok elmúltával jön el.",
    },
    goodToKnow: [
      "Kisebb léptékű munkákat vállalok. Ha bizonytalan, hogy az elképzelése belefér-e, írja le pár mondatban, és megírom.",
    ],
    faq: [
      { q: "Mikor a legjobb ültetni?", a: "Tavasszal és ősszel. Nyáron is lehet, de akkor az első hetekben sokkal több locsolásra van szükség, hogy a növény megeredjen." },
      { q: "Mit írjak meg, ha új ágyást szeretnék?", a: "Azt, hogy hol lenne (napos vagy árnyékos hely), körülbelül mekkora, és milyen hatást szeretne – színes virágágyást, kevés gondozást igénylő növényeket vagy takarást. Egy fotó a helyről sokat segít." },
      { q: "A beültetett ágyást később gondozni is tudja?", a: "Igen, az ágyások gondozása és a rendszeres kertfenntartás is a munkáim közé tartozik." },
    ],
    related: ["gyommentesites-agyasgondozas", "rendszeres-kertfenntartas", "kerti-takaritas-rendbetetel"],
  },
  {
    slug: "rendszeres-kertfenntartas",
    quoteId: "fenntartas",
    name: "Rendszeres kertfenntartás",
    situation: "Szeretné, ha a kert egész évben rendben lenne?",
    answer: "Megbeszélt rendszerességgel jövök, és mindig azt végzem el, amit a kert éppen kér.",
    metaTitle: "Kertfenntartás Keszthely – rendszeres kertgondozás egész évben",
    metaDescription: "Rendszeres kertfenntartás Keszthelyen, Hévízen és a Balaton nyugati partján: fűnyírás, sövény, gyomlálás, szezonális munkák egy megállapodásban, a kertjére szabva.",
    h1: "Rendszeres kertfenntartás Keszthelyen és környékén",
    lead: "Egy megállapodás, amelyben a kert egész évben megkapja, amire szüksége van: fűnyírás, sövény, ágyások, szezonális munkák – az Ön kertjére szabva.",
    problems: [
      { title: "Mindig van valami, amivel el van maradva", text: "A kert akkor rendezett, ha a munkák nem torlódnak fel. Rendszeres gondozással nincs többé „majd a hétvégén”." },
      { title: "Nyaralója van, és ritkán jár le", text: "Jó érzés úgy megérkezni, hogy a kert rendben várja. Megbeszélt időközönként akkor is gondozom, ha Ön éppen nincs ott." },
      { title: "Vendégeket fogad", text: "Apartmannál, kiadó háznál a kert az első benyomás része. A rendszeres fenntartás kiszámíthatóan rendezett környezetet ad." },
      { title: "Már nem bírja egyedül", text: "A kert örömét megtartani, a nehezét átadni – a rendszeres segítség éppen erről szól." },
    ],
    included: [
      { title: "Rendszeres kertgondozási megállapodás", text: "Megbeszélt gyakorisággal visszatérő alkalmak, például hetente, kéthetente vagy havonta." },
      { title: "Szezonális fenntartás", text: "Tavaszi kertnyitástól az őszi kertzárásig mindig az időszerű munkák." },
      { title: "Egyedi kertfenntartási csomag", text: "Ön dönti el, mi tartozzon bele: csak a fűnyírás, vagy a sövény, az ágyások és a lomb is." },
      { title: "Egyszeri munkák", text: "Ha a megállapodáson felül akad valami, azt külön megbeszéljük." },
    ],
    season: {
      title: "Hogyan indul?",
      text: "Az első alkalom jellemzően egy alaposabb rendbetétel, hogy legyen mit szinten tartani. Utána a megbeszélt ritmusban jövök, és a munkát mindig az évszakhoz igazítom.",
    },
    goodToKnow: [
      "Kezdheti egyetlen egyszeri munkával is: abból kiderül, jól tudunk-e együtt dolgozni.",
      "A gyakoriságot és a tartalmat a kertje mérete és az igényei alapján állítjuk össze – nincs előre gyártott csomag, amibe bele kell férnie.",
    ],
    faq: [
      { q: "Milyen gyakran jön?", a: "Megbeszélés szerint. Fő szezonban a legtöbb kertnek a heti vagy kétheti alkalom elég, télen ritkábban van teendő. A ritmust a kert mérete és az igényei alapján alakítjuk ki." },
      { q: "Mi tartozik a rendszeres fenntartásba?", a: "Amit Ön kér: jellemzően fűnyírás és szegélynyírás, sövény és bokrok igazítása, gyomlálás, lombgyűjtés, szezonális munkák. Az első egyeztetéskor végigvesszük, mire van szükség." },
      { q: "Mi van, ha én nem vagyok otthon vagy a nyaralóban?", a: "A részleteket – például a kertbe jutást – előre megbeszéljük. Írja meg az ajánlatkérésben, hogy nem lakik ott állandóan." },
    ],
    related: ["funyiras-gyepapolas", "sovenyvagas-metszes", "kerti-takaritas-rendbetetel"],
  },
];

export const serviceBySlug = (slug: string) => SERVICES.find((s) => s.slug === slug);
export const serviceHref = (slug: string) => `/szolgaltatasok/${slug}`;
