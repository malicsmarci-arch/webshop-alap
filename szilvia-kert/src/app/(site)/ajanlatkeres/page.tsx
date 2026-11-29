import type { Metadata } from "next";
import { Camera, Mail, MapPin, Phone } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { QuoteWizard } from "@/components/quote/quote-wizard";
import { formatPhone, SITE } from "@/config/site";
import { AREA_NAMES } from "@/content/areas";
import { pageMeta } from "@/lib/seo";

export const metadata: Metadata = pageMeta({
  title: "Ajánlatkérés és kapcsolat – kertgondozás Keszthely",
  description: "Kérjen ajánlatot kertgondozásra három rövid lépésben: válassza ki a munkát, töltsön fel fotót a kertről, és adja meg, hol érem el. Keszthely és a Balaton nyugati partja.",
  path: "/ajanlatkeres",
});

export default function QuotePage() {
  return (
    <>
      <PageHeader crumbs={[{ name: "Ajánlatkérés", path: "/ajanlatkeres" }]} title="Kérjen ajánlatot a kertjére" lead="Három rövid lépés, nagyjából két perc. Minél többet látok a kertből, annál pontosabb ajánlatot tudok adni." />

      <section className="wrap grid gap-10 pb-20 md:pb-28 lg:grid-cols-[1.35fr_0.65fr] lg:gap-14">
        <div>
          <QuoteWizard />
          <noscript>
            <p className="mt-6 rounded-2xl bg-mist p-5">
              Az ajánlatkérő űrlap JavaScript nélkül nem működik. Kérjük, engedélyezze a böngészőjében, majd töltse újra az oldalt.
              {SITE.phone ? ` Telefonon is elér: ${formatPhone(SITE.phone)}.` : ""}
              {SITE.email ? ` E-mail: ${SITE.email}.` : ""}
            </p>
          </noscript>
        </div>

        <aside className="space-y-6 lg:pt-2" data-track-place="ajanlat-oldalsav" aria-label="Elérhetőségek és tudnivalók">
          {(SITE.phone || SITE.email) && (
            <div className="rounded-3xl bg-yew p-7 text-white">
              <h2 className="font-display text-2xl">Inkább beszélne velem?</h2>
              <ul className="mt-5 space-y-4">
                {SITE.phone && (
                  <li>
                    <a href={`tel:${SITE.phone}`} className="flex items-center gap-3 text-xl font-semibold">
                      <Phone aria-hidden size={20} className="text-primrose" />
                      {formatPhone(SITE.phone)}
                    </a>
                    {SITE.phoneHours && <p className="ml-8 text-sm text-white/75">{SITE.phoneHours}</p>}
                  </li>
                )}
                {SITE.email && (
                  <li>
                    <a href={`mailto:${SITE.email}`} className="flex items-center gap-3 break-all font-semibold">
                      <Mail aria-hidden size={20} className="flex-none text-primrose" />
                      {SITE.email}
                    </a>
                  </li>
                )}
              </ul>
            </div>
          )}
          <div className="rounded-3xl bg-mist p-7">
            <h2 className="font-display text-2xl">Mit érdemes lefotózni?</h2>
            <ul className="mt-4 space-y-3 text-ink-soft">
              <li className="flex gap-3"><Camera aria-hidden size={20} className="mt-1 flex-none text-lawn" />Egy áttekintő kép a kertről, ahol a mérete is látszik.</li>
              <li className="flex gap-3"><Camera aria-hidden size={20} className="mt-1 flex-none text-lawn" />Közeli kép arról, amivel munka van: sövény, ágyás, benőtt rész.</li>
              <li className="flex gap-3"><Camera aria-hidden size={20} className="mt-1 flex-none text-lawn" />Ha szűk a bejárat vagy lejtős a telek, arról is egy kép.</li>
            </ul>
          </div>
          <div className="flex gap-3 px-1 text-ink-soft">
            <MapPin aria-hidden size={20} className="mt-1 flex-none text-lawn" />
            <p>{AREA_NAMES.join(", ")} és a Balaton nyugati partjának környező települései.</p>
          </div>
        </aside>
      </section>
    </>
  );
}
