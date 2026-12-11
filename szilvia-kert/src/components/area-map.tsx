import { AREAS, SERVICE_RADIUS_KM } from "@/content/areas";
import { BALATON } from "@/content/balaton-shape";

/**
 * Kertész-térkép: Keszthely körül a kb. 30 km-es munkaterület levélkoszorúval jelölve, a Balaton valós
 * partvonalával. Minden pont földrajzi koordinátából számolódik (lásd `project`), így a távolságok valósak.
 * A domborzatot nem szintvonal, hanem apró fák (Keszthelyi-hegység) és tanúhegyek (Tapolcai-medence) jelzik.
 * Saját rajz (SVG) – nincs külső térképszolgáltató, nincs süti, azonnal betölt.
 */
const SIZE = 600;
const CENTER = { lat: 46.768, lon: 17.243 }; // Keszthely
const KM_PER_LAT = 111.2;
const KM_PER_LON = 111.32 * Math.cos((CENTER.lat * Math.PI) / 180);
/** képpont / km: a koszorú a keret széléig ér, kis margóval */
const SCALE = (SIZE / 2 - 36) / SERVICE_RADIUS_KM;

const r1 = (n: number) => Math.round(n * 10) / 10;
function project(lat: number, lon: number) {
  return { x: r1(SIZE / 2 + (lon - CENTER.lon) * KM_PER_LON * SCALE), y: r1(SIZE / 2 - (lat - CENTER.lat) * KM_PER_LAT * SCALE) };
}

/** Zárt, simított görbe a pontokon át (Catmull–Rom → Bézier). */
function smoothClosed(pts: { x: number; y: number }[]) {
  const n = pts.length;
  const at = (i: number) => pts[(i + n) % n];
  let d = `M${pts[0].x} ${pts[0].y}`;
  for (let i = 0; i < n; i++) {
    const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    d += `C${r1(p1.x + (p2.x - p0.x) / 6)} ${r1(p1.y + (p2.y - p0.y) / 6)} ${r1(p2.x - (p3.x - p1.x) / 6)} ${r1(p2.y - (p3.y - p1.y) / 6)} ${p2.x} ${p2.y}`;
  }
  return `${d}Z`;
}

const LAKE = smoothClosed(BALATON.map(([lon, lat]) => project(lat, lon)));
const C = SIZE / 2;
const RADIUS = r1(SERVICE_RADIUS_KM * SCALE);

/** A koszorú levelei: a kör mentén váltakozva kifelé és befelé hajlanak; fent hely marad a feliratnak. */
const WREATH = Array.from({ length: 66 }, (_, i) => {
  const deg = (i * 360) / 66;
  const fromTop = Math.min(Math.abs(deg - 270), 360 - Math.abs(deg - 270));
  if (fromTop < 31) return null;
  const rad = (deg * Math.PI) / 180;
  return { x: r1(C + RADIUS * Math.cos(rad)), y: r1(C + RADIUS * Math.sin(rad)), rot: r1(deg + 90 + (i % 2 ? 34 : -34)), bloom: i % 11 === 5 };
}).filter((l) => l !== null);

type Anchor = "start" | "middle" | "end";
/** Tájékozódási pontok a körzetben (nem teljes lista). A felirat a pont fölött áll, a déli parton alatta. */
const LANDMARKS: [string, number, number, "above" | "below"][] = [
  ["Zalaszentgrót", 46.944, 17.079, "above"],
  ["Sümeg", 46.977, 17.282, "above"],
  ["Tapolca", 46.882, 17.441, "above"],
  ["Fonyód", 46.738, 17.555, "below"],
  ["Balatonmáriafürdő", 46.7, 17.385, "below"],
  ["Marcali", 46.585, 17.412, "above"],
  ["Zalakaros", 46.553, 17.126, "above"],
  ["Zalaapáti", 46.731, 17.108, "below"],
];
/** Lombos fák (0) és fenyők (1): a Keszthelyi-hegység erdeje, néhány szórvány fa a zalai és somogyi dombokon. */
const TREES: [number, number, 0 | 1][] = [
  [46.868, 17.262, 0], [46.852, 17.298, 1], [46.872, 17.325, 0], [46.838, 17.262, 1], [46.832, 17.322, 0], [46.856, 17.352, 1], [46.822, 17.29, 0], [46.842, 17.375, 0],
  [46.905, 17.18, 0], [46.86, 17.02, 1], [46.84, 16.985, 0], [46.69, 16.98, 0], [46.665, 17.02, 1],
  [46.62, 17.33, 0], [46.635, 17.365, 1], [46.6, 17.56, 0], [46.655, 17.5, 0], [46.94, 17.42, 1], [46.955, 17.455, 0],
];
/** Tanúhegyek: Badacsony (felirattal), Szent György-hegy, Csobánc. */
const BUTTES: [number, number][] = [[46.802, 17.497], [46.846, 17.452], [46.873, 17.507]];
/** Nádas a Kis-Balatonnál. */
const REEDS: [number, number][] = [[46.655, 17.165], [46.64, 17.205], [46.615, 17.18]];

export function AreaMap({ className, tone = "light" }: { className?: string; tone?: "light" | "dark" }) {
  const dark = tone === "dark";
  const ink = dark ? "#ffffff" : "var(--color-ink)";
  const halo = dark ? "#2a4a39" : "#fbfcf9";
  const leaf = dark ? "#a9d18c" : "var(--color-lawn)";
  const plant = dark ? "rgba(169,209,140,0.6)" : "rgba(53,112,42,0.5)";
  const water = dark ? "#4f9a8f" : "var(--color-balaton)";
  const badacsony = project(BUTTES[0][0], BUTTES[0][1]);
  const lakeLabel = project(46.752, 17.537);
  const boat = project(46.797, 17.61);
  const kis = project(46.64, 17.185);
  const label = { fontSize: 16, fontWeight: 600, fill: ink, stroke: halo, strokeWidth: 3.5, paintOrder: "stroke", strokeLinejoin: "round" } as const;
  const km10 = r1(10 * SCALE);
  return (
    <svg viewBox={`0 0 ${SIZE} ${SIZE}`} role="img" aria-labelledby="terkep-cim terkep-leiras" className={className}>
      {/* FONTOS: a <title> és a <desc> tartalma EGYETLEN szöveg legyen (sablonszöveg). Több darabból összerakva
          a böngésző összevonja a szövegcsomókat, és a React hidratálási hibát (#418) jelez. */}
      <title id="terkep-cim">{`Munkaterület: Keszthely kb. ${SERVICE_RADIUS_KM} km-es körzete`}</title>
      <desc id="terkep-leiras">{`Méretarányos térkép a Balaton nyugati medencéjéről. A levélkoszorú Keszthely kb. ${SERVICE_RADIUS_KM} km-es körzetét jelöli. Kiemelt települések: ${AREAS.map((a) => a.name).join(", ")}. A körzetbe esik többek között ${LANDMARKS.map((l) => l[0]).join(", ")} és Badacsony.`}</desc>
      <defs>
        <clipPath id="terkep-keret">
          <rect width={SIZE} height={SIZE} rx="28" />
        </clipPath>
        <path id="terkep-iv" d={`M${C - RADIUS - 2} ${C}A${RADIUS + 2} ${RADIUS + 2} 0 0 1 ${C + RADIUS + 2} ${C}`} />
        <path id="terkep-level" d="M0 0Q7-7 19 0Q7 7 0 0Z" />
        <g id="terkep-lombos">
          <path d="M0 0v6" fill="none" strokeWidth="1.6" strokeLinecap="round" />
          <circle cy="-4" r="5.500" stroke="none" />
        </g>
        <g id="terkep-fenyo">
          <path d="M0 1v5" fill="none" strokeWidth="1.6" strokeLinecap="round" />
          <path d="M0-11 5.500 2h-11Z" stroke="none" />
        </g>
        <g id="terkep-tanuhegy">
          <path d="M-15 7-7-6c2-2.600 12-2.600 14 0l8 13Z" stroke="none" />
          <path d="M-9 3h18M-6-1.500h12" fill="none" strokeWidth="1.200" strokeLinecap="round" opacity="0.55" />
        </g>
      </defs>
      <g clipPath="url(#terkep-keret)">
        <rect width={SIZE} height={SIZE} fill={dark ? "rgba(255,255,255,0.05)" : "#e9f0e1"} />
        {/* a munkaterület: világosabb „tisztás” a koszorún belül */}
        <circle cx={C} cy={C} r={RADIUS} fill={dark ? "rgba(255,255,255,0.07)" : "#fbfcf9"} />
        {/* a tó; kelet felé a keret szélén túl folytatódik */}
        <path d={LAKE} fill={water} stroke={dark ? "rgba(255,255,255,0.4)" : "var(--color-balaton-deep)"} strokeWidth="1.3" strokeLinejoin="round" />
        <path d={`M${kis.x - 8} ${kis.y - 20}c10-4 18 6 15 18s-2 22-11 24-11-12-10-22 1-17 6-20Z`} fill={water} fillOpacity="0.6" />
        {/* növényzet */}
        <g fill={plant} stroke={plant}>
          {TREES.map(([lat, lon, kind]) => {
            const p = project(lat, lon);
            return <use key={`${lat}-${lon}`} href={kind ? "#terkep-fenyo" : "#terkep-lombos"} x={p.x} y={p.y} />;
          })}
          {BUTTES.map(([lat, lon]) => {
            const p = project(lat, lon);
            return <use key={`${lat}-${lon}`} href="#terkep-tanuhegy" x={p.x} y={p.y} stroke={halo} />;
          })}
        </g>
        <g fill="none" stroke={plant} strokeWidth="1.5" strokeLinecap="round">
          {REEDS.map(([lat, lon]) => {
            const p = project(lat, lon);
            return <path key={`${lat}-${lon}`} d={`M${p.x} ${p.y}v-11M${p.x - 4} ${p.y}q-1-6-4-9M${p.x + 4} ${p.y}q1-6 4-9`} />;
          })}
        </g>
        {/* vitorlás a tavon */}
        <g transform={`translate(${boat.x} ${boat.y})`} fill="#fff" fillOpacity={dark ? 0.9 : 1}>
          <path d="M0-13v12h-8ZM2-10l6 9H2Z" />
          <path d="M-9 1h18l-3 4H-6Z" />
        </g>
        {/* levélkoszorú: a kb. 30 km-es körzet határa */}
        <circle cx={C} cy={C} r={RADIUS} fill="none" stroke={leaf} strokeWidth="1.4" strokeDasharray={`${r1(RADIUS * Math.PI * (298 / 180))} ${r1(RADIUS * Math.PI * 2)}`} transform={`rotate(-59 ${C} ${C})`} />
        {WREATH.map((l) =>
          l.bloom ? (
            <circle key={`${l.x}-${l.y}`} cx={l.x} cy={l.y} r="4.500" fill="var(--color-primrose)" stroke={halo} strokeWidth="1.5" />
          ) : (
            <use key={`${l.x}-${l.y}`} href="#terkep-level" fill={leaf} transform={`translate(${l.x} ${l.y}) rotate(${l.rot})`} />
          ),
        )}
        <text fontSize="16" fontWeight="700" letterSpacing="0.05em" fill={dark ? "var(--color-primrose)" : "var(--color-yew)"}>
          <textPath href="#terkep-iv" startOffset="50%" textAnchor="middle">{`kb. ${SERVICE_RADIUS_KM} km Keszthelytől`}</textPath>
        </text>
        {/* lépték */}
        <g stroke={ink} strokeOpacity="0.7" strokeWidth="1.5" fill="none">
          <path d={`M26 ${SIZE - 26}v-7M26 ${SIZE - 26}h${km10}M${26 + km10} ${SIZE - 26}v-7`} />
        </g>
        <text x={26 + km10 / 2} y={SIZE - 34} textAnchor="middle" fontSize="13" fontWeight="600" fill={ink} fillOpacity="0.8">10 km</text>
      </g>
      <text x={lakeLabel.x} y={lakeLabel.y} textAnchor="middle" fontFamily="var(--font-display)" fontStyle="italic" fontSize="18" fill={dark ? "#fff" : "var(--color-yew)"}>Balaton</text>
      <text x={kis.x + 2} y={kis.y + 44} textAnchor="middle" fontStyle="italic" fontSize="13" fill={ink} fillOpacity="0.75">Kis-Balaton</text>
      {/* tájékozódási pontok */}
      <text x={badacsony.x} y={badacsony.y - 13} textAnchor="middle" {...label}>Badacsony</text>
      {LANDMARKS.map(([name, lat, lon, side]) => {
        const p = project(lat, lon);
        return (
          <g key={name}>
            <circle cx={p.x} cy={p.y} r="4" fill={ink} stroke={halo} strokeWidth="1.5" />
            <text x={p.x} y={side === "above" ? p.y - 10 : p.y + 21} textAnchor="middle" {...label}>{name}</text>
          </g>
        );
      })}
      {/* kiemelt települések */}
      {AREAS.map((a) => {
        const p = project(a.map.lat, a.map.lon);
        const [dx, dy, anchor, onWater] = a.map.label;
        return (
          <g key={a.slug}>
            {a.base ? (
              <g transform={`translate(${p.x} ${p.y})`}>
                <circle r="15" fill="var(--color-primrose)" stroke={halo} strokeWidth="2.5" />
                {/* a logó három levele */}
                <g transform="translate(-10.500 -9.500) scale(0.66)" fill="var(--color-yew)">
                  <path d="M16 3c3.600 4.400 3.600 10.400 0 15.500C12.400 13.400 12.400 7.400 16 3Z" />
                  <path d="M3.500 13.500c5.200.300 9.200 3.300 11 9.500-5.400.400-9.800-3-11-9.500Z" />
                  <path d="M28.500 13.500c-5.200.300-9.200 3.300-11 9.500 5.400.400 9.800-3 11-9.500Z" />
                </g>
              </g>
            ) : (
              <circle cx={p.x} cy={p.y} r="5.500" fill="var(--color-primrose)" stroke={dark ? "var(--color-yew)" : "var(--color-yew)"} strokeWidth="2" />
            )}
            <text x={p.x + dx} y={p.y + dy} textAnchor={anchor as Anchor} {...label} {...(a.base ? { fontSize: 21, fontWeight: 700 } : {})} {...(onWater ? { stroke: "none", fill: dark ? "#fff" : "var(--color-yew-deep)" } : {})}>
              {a.name}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
