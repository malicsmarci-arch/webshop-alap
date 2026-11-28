import { BRAND, DIVISIONS, type DivisionKey } from "@/config/brand";

/**
 * Logó React-komponensek (a márkanév a központi konfigurációból). Egyszerű, szövegalapú logó –
 * a saját logóra cserélhető. Színe a `currentColor`-t követi (világos/sötét háttéren is működik).
 */
export function Mark({ className, accent = "var(--color-bronze)", title }: { className?: string; accent?: string; title?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={className} {...(title ? { role: "img", "aria-label": title } : { "aria-hidden": true })}>
      <circle cx="24" cy="24" r="21" fill="none" stroke="currentColor" strokeWidth={2} />
      <circle cx="36" cy="12" r="4" fill={accent} />
      <path d="M15 31c3-9 6-13 9-13s6 4 9 13" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" />
    </svg>
  );
}

export function Wordmark({ className, title }: { className?: string; title?: string }) {
  return (
    <span className={`font-display tracking-[0.12em] ${className ?? ""}`} {...(title ? { role: "img", "aria-label": title } : { "aria-hidden": true })}>
      {BRAND.name}
    </span>
  );
}

/** Teljes logó: jelkép + szöveges név, opcionális almárka-jelöléssel. */
export function Logo({ className, division, size = "md", showMark = true }: { className?: string; division?: DivisionKey | null; size?: "sm" | "md" | "lg"; showMark?: boolean }) {
  const text = size === "sm" ? "text-base" : size === "lg" ? "text-2xl" : "text-xl";
  const mh = size === "sm" ? "size-6" : size === "lg" ? "size-10" : "size-8";
  const label = `${BRAND.name}${division ? ` ${DIVISIONS[division].suffix}` : ""}`;
  return (
    <span className={`inline-flex items-center gap-2.5 ${className ?? ""}`} role="img" aria-label={label}>
      {showMark && <Mark className={`${mh} shrink-0`} />}
      <Wordmark className={`${text} leading-none`} />
      {division && (
        <>
          <span className="h-4 w-px bg-current opacity-35" aria-hidden />
          <span className="text-[0.66rem] font-semibold tracking-[0.32em] uppercase" style={{ color: DIVISIONS[division].accent }} aria-hidden>
            {DIVISIONS[division].suffix}
          </span>
        </>
      )}
    </span>
  );
}

/** Almárka-címke szövegben (főmárka + üzletág kis jelvényként) */
export function DivisionTag({ division, className, onDark = false }: { division: DivisionKey; className?: string; onDark?: boolean }) {
  const accent = onDark ? DIVISIONS[division].accentOnDark : DIVISIONS[division].accent;
  return (
    <span className={`inline-flex items-center gap-2 text-[0.7rem] font-semibold tracking-[0.26em] uppercase ${className ?? ""}`}>
      <span className="size-1.5 rounded-full" style={{ background: accent }} aria-hidden />
      <span>{BRAND.name}</span>
      <span style={{ color: accent }}>{DIVISIONS[division].suffix}</span>
    </span>
  );
}
