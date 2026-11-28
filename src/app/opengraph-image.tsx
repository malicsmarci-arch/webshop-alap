import { ImageResponse } from "next/og";
import { BRAND, DIVISIONS, DIVISION_ORDER } from "@/config/brand";
import { logoSvg } from "@/components/brand/svg";

export const alt = `${BRAND.name} – ${BRAND.taglineShort}`;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/** Megosztási kép (Open Graph) – a központi márkaadatokból generálva. */
export default function OgImage() {
  const logo = `data:image/svg+xml;base64,${Buffer.from(logoSvg({ color: BRAND.theme.paper, accent: "#9fd0cc" })).toString("base64")}`;
  const dots = Array.from({ length: 5 }, (_, i) => i);
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", background: BRAND.theme.ink, color: BRAND.theme.paper, position: "relative" }}>
        <div style={{ position: "absolute", right: 60, top: 0, bottom: 0, width: 340, display: "flex", flexDirection: "column", justifyContent: "center", gap: 22 }}>
          {dots.map((i) => <div key={i} style={{ width: 280 - i * 30, height: 44, borderRadius: 22, background: ["#2f5d62", "#4f8a8b", "#a7c4bc", "#dfe8e3", "#d9b26f"][i] }} />)}
        </div>
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", padding: 72, width: 780 }}>
          { }
          <img src={logo} height={64} alt="" />
          <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
            <div style={{ fontSize: 62, lineHeight: 1.05 }}>{BRAND.tagline}</div>
            <div style={{ fontSize: 22, opacity: 0.7, display: "flex", gap: 22 }}>
              {DIVISION_ORDER.map((k) => <span key={k}>{`${BRAND.name} ${DIVISIONS[k].suffix}`}</span>)}
            </div>
          </div>
        </div>
      </div>
    ),
    size,
  );
}
