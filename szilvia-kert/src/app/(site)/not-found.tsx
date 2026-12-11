import Link from "next/link";
import { PhoneButton } from "@/components/cta";
import { SERVICES, serviceHref } from "@/content/services";

export default function NotFound() {
  return (
    <section className="wrap section">
      <h1 className="display-2 max-w-[20ch]">Ezt az oldalt benőtte a gaz.</h1>
      <p className="lead mt-3 max-w-[48ch] text-ink-soft">A keresett oldal nem található – lehet, hogy elírás volt a címben, vagy az oldal már máshol van.</p>
      <div className="mt-6 flex flex-wrap gap-3" data-track-place="404">
        <Link href="/" className="btn btn-dark">Vissza a főoldalra</Link>
        <PhoneButton variant="outline" />
      </div>
      <h2 className="mt-10 font-display text-xl font-semibold">Talán ezt kereste</h2>
      <ul className="mt-3 flex flex-wrap gap-2">
        {SERVICES.map((s) => (
          <li key={s.slug}>
            <Link href={serviceHref(s.slug)} className="inline-block rounded-full bg-mist px-4 py-2 font-medium text-yew hover:bg-balaton/50">{s.name}</Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
