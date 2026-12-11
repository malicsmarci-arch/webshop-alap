import { CallCta } from "./cta";

/** Az oldalak záró szakasza: egy mondat, egy cselekvés – a hívás. */
export function ClosingCta({ title = "Beszéljük meg a kertjét.", text = "Hívjon, egyeztetünk egy időpontot, megnézzük a kertet a helyszínen, és személyre szóló ajánlatot adunk." }: { title?: string; text?: string }) {
  return (
    <section className="bg-yew text-white">
      <div className="wrap section">
        <h2 className="display-2 max-w-[22ch]">{title}</h2>
        <p className="lead mt-3 max-w-[52ch] text-white/85">{text}</p>
        <CallCta place="zaro-cta" className="mt-6" note={null} />
      </div>
    </section>
  );
}
