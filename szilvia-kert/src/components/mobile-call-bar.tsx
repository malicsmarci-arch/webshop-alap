import { Phone } from "lucide-react";
import { formatPhone, SITE } from "@/config/site";

/**
 * Mobil hívósáv: a képernyő alján végig látszik, így a telefonszám görgetés közben is egy koppintásra van.
 * (Keskeny képernyőn a fejlécben a logó mellett nem fér el olvashatóan a teljes szám.)
 */
export function MobileCallBar() {
  return (
    <div data-track-place="mobil-sav" className="fixed inset-x-0 bottom-0 z-30 border-t border-yew-deep bg-yew px-3 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] lg:hidden">
      <a href={`tel:${SITE.phone}`} className="sticky-call btn btn-primary !min-h-12 w-full">
        <Phone aria-hidden size={19} strokeWidth={2.4} />
        <span>Hívjon: {formatPhone(SITE.phone)}</span>
      </a>
    </div>
  );
}
