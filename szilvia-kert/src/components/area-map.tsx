import { AREAS } from "@/content/areas";

/**
 * Sematikus térkép a Keszthelyi-öbölről és a kiszolgált településekről.
 * Saját rajz (SVG) – nincs külső térképszolgáltató, nincs süti, azonnal betölt.
 */
export function AreaMap({ className, tone = "light" }: { className?: string; tone?: "light" | "dark" }) {
  const dark = tone === "dark";
  const label = dark ? "#ffffff" : "var(--color-ink)";
  return (
    <svg viewBox="0 0 600 420" role="img" aria-labelledby="terkep-cim terkep-leiras" className={className}>
      <title id="terkep-cim">Szolgáltatási terület a Balaton nyugati partján</title>
      <desc id="terkep-leiras">Sematikus térkép: {AREAS.map((a) => a.name).join(", ")} a Keszthelyi-öböl körül.</desc>
      <defs>
        <clipPath id="terkep-keret">
          <rect width="600" height="420" rx="28" />
        </clipPath>
      </defs>
      <g clipPath="url(#terkep-keret)">
        <rect width="600" height="420" fill={dark ? "rgba(255,255,255,0.06)" : "#fff"} opacity={dark ? 1 : 0.6} />
        {/* a Keszthelyi-hegység szintvonalai */}
        <g fill="none" stroke={dark ? "rgba(255,255,255,0.16)" : "var(--color-line)"} strokeWidth="1.4">
          <path d="M225 118c40-34 108-44 170-22s98 20 150 4" />
          <path d="M250 96c34-26 88-32 138-16s86 16 128 4" />
          <path d="M282 74c26-16 62-18 98-8s62 10 92 2" />
        </g>
        {/* a tó: a keret szélén túlfut, mert a Balaton kelet felé folytatódik */}
        <path d="M214 186c36 4 71 10 96 20 30 12 55 26 85 30 35 4 70 2 105 6 40 6 75 16 110 22v166H225c-25-50-23-190-11-244Z" fill={dark ? "var(--color-balaton-deep)" : "var(--color-balaton)"} opacity={dark ? 0.6 : 0.8} />
        <g fill="none" stroke={dark ? "rgba(255,255,255,0.28)" : "#fff"} strokeWidth="1.6" strokeLinecap="round">
          <path d="M290 300c14-7 28-7 42 0s28 7 42 0" />
          <path d="M440 348c14-7 28-7 42 0s28 7 42 0" />
          <path d="M256 362c12-6 24-6 36 0" />
        </g>
        <text x="408" y="318" fontFamily="var(--font-display)" fontStyle="italic" fontSize="28" fill={dark ? "rgba(255,255,255,0.8)" : "var(--color-yew)"}>Balaton</text>
        <text x="398" y="56" fontSize="13" fill={dark ? "rgba(255,255,255,0.6)" : "var(--color-ink-soft)"}>Keszthelyi-hegység</text>
      </g>
      {/* települések */}
      {AREAS.map((a) => {
        const { x, y, label: pos } = a.map;
        const tx = pos === "left" ? x - (a.base ? 26 : 16) : pos === "right" ? x + 16 : x;
        const ty = pos === "top" ? y - 18 : pos === "bottom" ? y + 30 : y + 6;
        const anchor = pos === "left" ? "end" : pos === "right" ? "start" : "middle";
        return (
          <g key={a.slug}>
            {a.base && <circle cx={x} cy={y} r="17" fill="none" stroke="var(--color-primrose)" strokeWidth="2" />}
            <circle cx={x} cy={y} r={a.base ? 9 : 7} fill={a.base ? "var(--color-primrose)" : dark ? "#fff" : "var(--color-yew)"} stroke={dark ? "var(--color-yew)" : "#fff"} strokeWidth="2.5" />
            <text x={tx} y={ty} textAnchor={anchor} fontSize={a.base ? 21 : 17} fontWeight={a.base ? 700 : 600} fill={label}>
              {a.name}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
