import { AREAS, SERVICE_RADIUS_KM } from "@/content/areas";
import { BALATON } from "@/content/balaton-shape";

/**
 * Méretarányos térkép: Keszthely körül a kb. 30 km-es munkaterület, a Balaton valós partvonalával.
 * Minden pont földrajzi koordinátából számolódik (lásd `project`), így a távolságok és az irányok valósak.
 * Saját rajz (SVG) – nincs külső térképszolgáltató, nincs süti, azonnal betölt.
 */
const SIZE = 600;
const CENTER = { lat: 46.768, lon: 17.243 }; // Keszthely
const KM_PER_LAT = 111.2;
const KM_PER_LON = 111.32 * Math.cos((CENTER.lat * Math.PI) / 180);
/** képpont / km: a kör a keret széléig ér, kis margóval */
const SCALE = (SIZE / 2 - 34) / SERVICE_RADIUS_KM;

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

type Anchor = "start" | "middle" | "end";
/** Tájékozódási pontok a körzetben (nem teljes lista). [név, szélesség, hosszúság, címke dx, dy, igazítás] */
const LANDMARKS: [string, number, number, number, number, Anchor][] = [
  ["Zalaszentgrót", 46.944, 17.079, 0, -12, "middle"],
  ["Sümeg", 46.977, 17.282, 0, -12, "middle"],
  ["Tapolca", 46.882, 17.441, 0, -12, "middle"],
  ["Badacsony", 46.803, 17.5, 2, -26, "start"],
  ["Fonyód", 46.738, 17.555, 0, 24, "middle"],
  ["Balatonmáriafürdő", 46.7, 17.385, 0, 24, "middle"],
  ["Marcali", 46.585, 17.412, 0, 24, "middle"],
  ["Zalakaros", 46.553, 17.126, 0, 24, "middle"],
  ["Zalaapáti", 46.731, 17.108, -11, 6, "end"],
];

export function AreaMap({ className, tone = "light" }: { className?: string; tone?: "light" | "dark" }) {
  const dark = tone === "dark";
  const ink = dark ? "#ffffff" : "var(--color-ink)";
  const soft = dark ? "rgba(255,255,255,0.78)" : "var(--color-ink-soft)";
  const halo = dark ? "var(--color-yew)" : "#fbfcf9";
  const c = SIZE / 2;
  const radius = r1(SERVICE_RADIUS_KM * SCALE);
  const hills = project(46.862, 17.265);
  const lakeLabel = project(46.743, 17.44);
  const kis = project(46.645, 17.185);
  return (
    <svg viewBox={`0 0 ${SIZE} ${SIZE}`} role="img" aria-labelledby="terkep-cim terkep-leiras" className={className}>
      {/* FONTOS: a <title> és a <desc> tartalma EGYETLEN szöveg legyen (sablonszöveg). Több darabból összerakva
          a böngésző összevonja a szövegcsomókat, és a React hidratálási hibát (#418) jelez. */}
      <title id="terkep-cim">{`Munkaterület: Keszthely kb. ${SERVICE_RADIUS_KM} km-es körzete`}</title>
      <desc id="terkep-leiras">{`Méretarányos térkép a Balaton nyugati medencéjéről. A kör Keszthely kb. ${SERVICE_RADIUS_KM} km-es körzetét jelöli. Kiemelt települések: ${AREAS.map((a) => a.name).join(", ")}. A körzetbe esik többek között ${LANDMARKS.map((l) => l[0]).join(", ")}.`}</desc>
      <defs>
        <clipPath id="terkep-keret">
          <rect width={SIZE} height={SIZE} rx="28" />
        </clipPath>
        {/* a felirat íve a kör fölött */}
        <path id="terkep-iv" d={`M${c - radius - 9} ${c}A${radius + 9} ${radius + 9} 0 0 1 ${c + radius + 9} ${c}`} />
      </defs>
      <g clipPath="url(#terkep-keret)">
        <rect width={SIZE} height={SIZE} fill={dark ? "rgba(255,255,255,0.06)" : "#fbfcf9"} />
        {/* a munkaterület */}
        <circle cx={c} cy={c} r={radius} fill="var(--color-primrose)" fillOpacity={dark ? 0.1 : 0.16} />
        <circle cx={c} cy={c} r={r1(radius / 2)} fill="none" stroke={dark ? "rgba(255,255,255,0.14)" : "rgba(30,59,44,0.14)"} strokeWidth="1.2" strokeDasharray="2 7" />
        {/* a tó; kelet felé a keret szélén túl folytatódik */}
        <path d={LAKE} fill={dark ? "var(--color-balaton-deep)" : "var(--color-balaton)"} fillOpacity={dark ? 0.85 : 1} stroke={dark ? "rgba(255,255,255,0.35)" : "var(--color-balaton-deep)"} strokeWidth="1.2" />
        <ellipse cx={kis.x} cy={kis.y} rx="13" ry="24" transform={`rotate(-14 ${kis.x} ${kis.y})`} fill={dark ? "var(--color-balaton-deep)" : "var(--color-balaton)"} fillOpacity="0.55" />
        <text x={kis.x} y={kis.y + 42} textAnchor="middle" fontStyle="italic" fontSize="14" fill={soft}>Kis-Balaton</text>
        {/* a Keszthelyi-hegység */}
        <g fill="none" stroke={dark ? "rgba(255,255,255,0.22)" : "rgba(30,59,44,0.22)"} strokeWidth="1.4" strokeLinecap="round">
          <path d={`M${hills.x - 52} ${hills.y + 4}c18-22 44-26 62-12s34 10 48-2`} />
          <path d={`M${hills.x - 34} ${hills.y - 14}c14-14 32-16 46-6s26 8 36 0`} />
        </g>
        <text x={hills.x + 4} y={hills.y - 30} textAnchor="middle" fontStyle="italic" fontSize="14" fill={soft}>Keszthelyi-hegység</text>
        <circle cx={c} cy={c} r={radius} fill="none" stroke="var(--color-primrose-deep)" strokeWidth="2.5" strokeDasharray="9 7" />
        <text fontSize="17" fontWeight="700" letterSpacing="0.04em" fill={dark ? "var(--color-primrose)" : "var(--color-yew)"}>
          <textPath href="#terkep-iv" startOffset="50%" textAnchor="middle">{`kb. ${SERVICE_RADIUS_KM} km Keszthelytől`}</textPath>
        </text>
      </g>
      {/* tájékozódási pontok */}
      {LANDMARKS.map(([name, lat, lon, dx, dy, anchor]) => {
        const p = project(lat, lon);
        return (
          <g key={name}>
            <circle cx={p.x} cy={p.y} r="4" fill={dark ? "rgba(255,255,255,0.85)" : "var(--color-yew-soft)"} />
            <text x={p.x + dx} y={p.y + dy} textAnchor={anchor} fontSize="17" fontWeight="500" fill={soft} stroke={halo} strokeWidth="4" paintOrder="stroke" strokeLinejoin="round">
              {name}
            </text>
          </g>
        );
      })}
      <text x={lakeLabel.x} y={lakeLabel.y} textAnchor="middle" fontFamily="var(--font-display)" fontStyle="italic" fontSize="19" fill={dark ? "rgba(255,255,255,0.92)" : "var(--color-yew)"}>Balaton</text>
      {/* kiemelt települések */}
      {AREAS.map((a) => {
        const p = project(a.map.lat, a.map.lon);
        const [dx, dy, anchor] = a.map.label;
        return (
          <g key={a.slug}>
            {!a.base && Math.abs(dy) > 14 && <line x1={p.x} y1={p.y} x2={p.x} y2={p.y + dy + 5} stroke={ink} strokeOpacity="0.55" strokeWidth="1.3" />}
            {a.base && <circle cx={p.x} cy={p.y} r="15" fill="none" stroke="var(--color-primrose)" strokeWidth="2.5" />}
            <circle cx={p.x} cy={p.y} r={a.base ? 8 : 5.5} fill={a.base ? "var(--color-primrose)" : dark ? "#fff" : "var(--color-yew)"} stroke={dark ? "var(--color-yew)" : "#fff"} strokeWidth="2" />
            <text x={p.x + dx} y={p.y + dy} textAnchor={anchor} fontSize={a.base ? 22 : 17} fontWeight={a.base ? 700 : 600} fill={ink} stroke={halo} strokeWidth={a.base ? 4 : 3} paintOrder="stroke" strokeLinejoin="round">
              {a.name}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
