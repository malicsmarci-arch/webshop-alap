/**
 * Termékkép: feltöltött vagy statikus kép, illetve – amíg nincs valódi fotó – színes helyőrző.
 * Helyőrző: `src = "placeholder:#B0172B"` (vagy üres src + `color`), a termék monogramjával.
 * A helyőrzőt a felület „illusztráció” címkével jelöli: nem valódi termékfotó.
 */
export function isPlaceholder(src: string | null | undefined): boolean {
  return !src || src.startsWith("placeholder:");
}

function placeholderColor(src: string | null | undefined, color?: string | null): string {
  const fromSrc = src?.startsWith("placeholder:") ? src.slice("placeholder:".length) : null;
  const c = fromSrc || color || "#C9B8A8";
  return /^#[0-9a-f]{3,8}$/i.test(c) ? c : "#C9B8A8";
}

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter((w) => /^[\p{L}\d]/u.test(w))
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");

/**
 * `alt=""` → díszítő kép (a környező elem már megnevezi): a helyőrző rejtett a kisegítő technológiák elől.
 * `monogram={false}` → monogram nélkül (pl. bélyegkép gombon, ahol a gomb felirata a kép alt szövege).
 */
export function ProductImage({ src, alt, name, color, className = "", monogram = true }: { src?: string | null; alt: string; name: string; color?: string | null; className?: string; monogram?: boolean }) {
  if (!isPlaceholder(src)) {
    // eslint-disable-next-line @next/next/no-img-element -- feltöltött/statikus kép, méretét a konténer adja
    return <img src={src!} alt={alt} className={`object-cover ${className}`} loading="lazy" />;
  }
  const c = placeholderColor(src, color);
  const a11y = alt ? { role: "img", "aria-label": alt } : { "aria-hidden": true };
  return (
    <div {...a11y} className={`flex items-center justify-center ${className}`} style={{ background: `radial-gradient(circle at 30% 25%, color-mix(in srgb, ${c} 55%, white), ${c} 70%)` }}>
      {monogram && <span aria-hidden className="font-display text-3xl text-white/90 drop-shadow-sm">{initials(name)}</span>}
    </div>
  );
}

/** Színminta-pötty változatválasztóhoz és kártyához. */
export function Swatch({ color, title }: { color: string; title: string }) {
  return <span title={title} className="inline-block size-4 rounded-full border border-black/10" style={{ background: color }} />;
}
