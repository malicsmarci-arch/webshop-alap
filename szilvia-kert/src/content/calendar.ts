/**
 * Szezonális munkák: mi időszerű az adott hónapban. A főoldal az aktuális hónap teendőit mutatja,
 * így mindig aktuális ajánlattal fogadja a látogatót. A `service` a kapcsolódó szolgáltatás slugja.
 */
export interface MonthEntry {
  name: string;
  tasks: { label: string; service: string }[];
}

const t = (label: string, service: string) => ({ label, service });

export const CALENDAR: MonthEntry[] = [
  { name: "Január", tasks: [t("Téli terület-előkészítés", "fukaszalas-terulettisztitas"), t("Fagymentes napokon metszés", "metszes-disznovenyapolas"), t("Éves kertfenntartás megbeszélése", "rendszeres-kertfenntartas"), t("Tavaszi kertépítés megtervezése", "kertepites")] },
  { name: "Február", tasks: [t("Cserjék és díszfák metszése", "metszes-disznovenyapolas"), t("Sövények visszavágása", "sovenynyiras"), t("Benőtt területek megtisztítása", "fukaszalas-terulettisztitas"), t("Tavaszi kertnyitás időpontjának egyeztetése", "tavaszi-oszi-kertrendezes")] },
  { name: "Március", tasks: [t("Tavaszi kertnyitás", "tavaszi-oszi-kertrendezes"), t("Gyepszellőztetés, felülvetés", "gyepszelloztetes-gyepfelujitas"), t("Évelők és díszfüvek visszavágása", "metszes-disznovenyapolas"), t("Ágyások kialakítása, ültetés", "kertepites")] },
  { name: "Április", tasks: [t("Az első fűnyírások", "funyiras"), t("Tápanyag-utánpótlás a gyepnek", "gyepszelloztetes-gyepfelujitas"), t("Növényültetés, füvesítés", "kertepites"), t("Ágyások gondozása", "metszes-disznovenyapolas")] },
  { name: "Május", tasks: [t("Rendszeres fűnyírás", "funyiras"), t("Virág- és növényültetés", "kertepites"), t("Sövény első nyírása", "sovenynyiras"), t("Növényápolás", "metszes-disznovenyapolas")] },
  { name: "Június", tasks: [t("Heti-kétheti fűnyírás", "funyiras"), t("Sövény formára nyírása", "sovenynyiras"), t("Ágyások gondozása", "metszes-disznovenyapolas"), t("Magasra nőtt fű kaszálása", "fukaszalas-terulettisztitas")] },
  { name: "Július", tasks: [t("Fűnyírás magasabb vágással", "funyiras"), t("Növényápolás, visszavágások", "metszes-disznovenyapolas"), t("Fűkaszálás", "fukaszalas-terulettisztitas"), t("Kert rendben tartása, amíg nyaral", "rendszeres-kertfenntartas")] },
  { name: "Augusztus", tasks: [t("Örökzöld sövények nyírása", "sovenynyiras"), t("Fűnyírás", "funyiras"), t("Növényápolás", "metszes-disznovenyapolas"), t("Őszi ültetés megtervezése", "kertepites")] },
  { name: "Szeptember", tasks: [t("Gyepszellőztetés, felülvetés", "gyepszelloztetes-gyepfelujitas"), t("Őszi növényültetés, füvesítés", "kertepites"), t("Sövénytelepítés", "kertepites"), t("Növényápolás, visszavágások", "metszes-disznovenyapolas")] },
  { name: "Október", tasks: [t("Őszi kertrendezés, lombgyűjtés", "tavaszi-oszi-kertrendezes"), t("Gyepszellőztetés, felülvetés", "gyepszelloztetes-gyepfelujitas"), t("Növényápolás, visszavágások", "metszes-disznovenyapolas"), t("Az utolsó fűnyírások", "funyiras")] },
  { name: "November", tasks: [t("Őszi kertrendezés, lombgyűjtés", "tavaszi-oszi-kertrendezes"), t("Lehullott ágak, zöldhulladék elszállítása", "tavaszi-oszi-kertrendezes"), t("Növényápolás, visszavágások", "metszes-disznovenyapolas"), t("Tavaszi kertindítás előkészítése", "kertepites")] },
  { name: "December", tasks: [t("Téli terület-előkészítés", "fukaszalas-terulettisztitas"), t("Benőtt telkek megtisztítása", "fukaszalas-terulettisztitas"), t("Elmaradt lombgyűjtés", "tavaszi-oszi-kertrendezes"), t("Tavaszi kertindítás előkészítése", "kertepites")] },
];

/** Az aktuális hónap indexe (0–11) magyar idő szerint. */
export function currentMonthIndex(now = new Date()): number {
  return Number(new Intl.DateTimeFormat("en-US", { timeZone: "Europe/Budapest", month: "numeric" }).format(now)) - 1;
}
