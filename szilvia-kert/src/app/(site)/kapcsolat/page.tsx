import type { Metadata } from "next";
import { MapPin, Phone } from "lucide-react";
import { FacebookIcon } from "@/components/facebook-icon";
import { FaqList } from "@/components/faq-list";
import { JsonLd } from "@/components/json-ld";
import { PageHeader } from "@/components/page-header";
import { formatPhone, SITE } from "@/config/site";
import { AREA_NAMES } from "@/content/areas";
import { FAQ } from "@/content/faq";
import { faqSchema, pageMeta } from "@/lib/seo";

export const metadata: Metadata = pageMeta({
  title: "Kapcsolat – kertfenntartás és kertépítés Keszthely",
  description: `Hívjon: ${formatPhone(SITE.phone)}. Egyeztetünk egy időpontot, megnézzük a kertet a helyszínen, és személyre szóló ajánlatot adunk. Keszthely és a Balaton nyugati partja.`,
  path: "/kapcsolat",
});

const STEPS = [
  { title: "Felhív minket", text: "Röviden elmondja, miben segíthetünk, és egyeztetünk egy időpontot." },
  { title: "Megnézzük a kertet", text: "Minden munkát megnézünk a helyszínen – így pontos, személyre szóló ajánlatot adunk." },
  { title: "Elvégezzük a munkát", text: "A megbeszélt időpontban jövünk, a zöldhulladékot igény szerint elszállítjuk." },
];

export default function ContactPage() {
  return (
    <>
      <JsonLd data={faqSchema(FAQ)} />
      <PageHeader crumbs={[{ name: "Kapcsolat", path: "/kapcsolat" }]} title="Hívjon, megbeszéljük" lead="Telefonon tudunk a leggyorsabban egyeztetni. Ha éppen nem tudjuk felvenni, visszahívjuk." />

      <section className="wrap grid gap-6 pb-10 md:pb-14 lg:grid-cols-[1.1fr_0.9fr] lg:gap-10" data-track-place="kapcsolat">
        <div className="rounded-3xl bg-yew p-7 text-white md:p-9">
          <p className="text-white/80">Telefon</p>
          <a href={`tel:${SITE.phone}`} className="mt-1 inline-flex items-center gap-3 font-display text-[2rem] font-bold leading-tight underline-offset-4 hover:underline sm:text-[2.5rem]">
            <Phone aria-hidden size={30} className="flex-none text-primrose" />
            {formatPhone(SITE.phone)}
          </a>
          {SITE.phoneHours && <p className="mt-2 text-white/80">{SITE.phoneHours}</p>}
          <p className="mt-5">
            <a href={`tel:${SITE.phone}`} className="btn btn-primary">Hívás indítása</a>
          </p>
          {SITE.social.facebook && (
            <p className="mt-6 border-t border-white/15 pt-5">
              <a href={SITE.social.facebook} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 font-semibold underline-offset-4 hover:underline">
                <FacebookIcon /> Kövessen a Facebookon
              </a>
            </p>
          )}
          <p className="mt-6 flex gap-3 border-t border-white/15 pt-5 text-white/85">
            <MapPin aria-hidden size={20} className="mt-1 flex-none text-primrose" />
            <span>{AREA_NAMES.join(", ")} és a Balaton nyugati partjának környező települései.</span>
          </p>
        </div>

        <div className="rounded-3xl bg-mist p-7 md:p-9">
          <h2 className="display-3">Így zajlik</h2>
          <ol className="mt-5 space-y-5">
            {STEPS.map((s, i) => (
              <li key={s.title} className="flex gap-4">
                <span aria-hidden className="grid size-9 flex-none place-items-center rounded-full bg-yew font-display font-semibold text-white">{i + 1}</span>
                <span>
                  <span className="block font-semibold">{s.title}</span>
                  <span className="block text-ink-soft">{s.text}</span>
                </span>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="wrap grid gap-6 pb-12 md:pb-16 lg:grid-cols-[0.7fr_1.3fr] lg:gap-12" aria-labelledby="gyik">
        <h2 id="gyik" className="display-3">Gyakori kérdések</h2>
        <FaqList items={FAQ} />
      </section>
    </>
  );
}
