import { Phone } from "lucide-react";
import { formatPhone, SITE } from "@/config/site";
import { cn } from "@/lib/cn";

/**
 * A fő cselekvés: telefonhívás. Az oldalon nincs űrlap és nincs e-mail – minden gomb hívást indít.
 * A szám mindig látszik a gombon, így asztali gépről leolvasva is tárcsázható.
 */
export function PhoneButton({ className, variant = "primary", label }: { className?: string; variant?: "primary" | "dark" | "outline"; label?: string }) {
  return (
    <a href={`tel:${SITE.phone}`} className={cn("btn", variant === "primary" ? "btn-primary" : variant === "dark" ? "btn-dark" : "btn-outline", className)}>
      <Phone aria-hidden size={19} strokeWidth={2.3} />
      <span>{label ?? formatPhone(SITE.phone)}</span>
    </a>
  );
}

/** Hívásgomb rövid kísérőszöveggel. A `place` a mérésben azonosítja, honnan indult a hívás. */
export function CallCta({ place, className, variant, note = "Minden munkát megnézünk a helyszínen, és utána adunk ajánlatot." }: { place: string; className?: string; variant?: "primary" | "dark" | "outline"; note?: string | null }) {
  return (
    <div data-track-place={place} className={className}>
      <PhoneButton variant={variant} label={`Hívjon: ${formatPhone(SITE.phone)}`} />
      {note && <p className="mt-3 text-[0.9375rem] opacity-80">{note}</p>}
    </div>
  );
}
