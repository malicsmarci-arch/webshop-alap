import type { QuoteServiceId } from "@/lib/quote";
import { CtaPair } from "./cta";
import { Sprig } from "./sprig";

/** Az oldalak záró szakasza: egy mondat, egy cselekvés. */
export function ClosingCta({ title = "Mondja el, mit kér a kertje.", text = "Írja le pár szóban, csatoljon néhány fotót, és személyre szóló ajánlatot kap. Kötelezettség nélkül.", service }: { title?: string; text?: string; service?: QuoteServiceId }) {
  return (
    <section className="relative overflow-hidden bg-yew text-white">
      <Sprig seed={2} className="pointer-events-none absolute -right-10 -top-10 hidden h-[34rem] text-white/15 md:block" />
      <div className="wrap relative py-20 md:py-28">
        <h2 className="display-2 max-w-[16ch]">{title}</h2>
        <p className="lead mt-5 max-w-[44ch] text-white/85">{text}</p>
        <CtaPair service={service} place="zaro-cta" className="mt-9" />
      </div>
    </section>
  );
}
