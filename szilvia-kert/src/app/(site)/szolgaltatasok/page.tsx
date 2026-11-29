import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { ClosingCta } from "@/components/closing-cta";
import { PageHeader } from "@/components/page-header";
import { SERVICES, serviceHref } from "@/content/services";
import { pageMeta } from "@/lib/seo";

export const metadata: Metadata = pageMeta({
  title: "Kertészeti szolgáltatások Keszthelyen és környékén",
  description: "Fűnyírás, sövényvágás, gyommentesítés, kerti takarítás, ültetés és rendszeres kertfenntartás Keszthelyen és a Balaton nyugati partján. Nézze meg, miben tudok segíteni.",
  path: "/szolgaltatasok",
});

export default function ServicesPage() {
  return (
    <>
      <PageHeader crumbs={[{ name: "Szolgáltatások", path: "/szolgaltatasok" }]} title="Kertészeti szolgáltatások" lead="Egyetlen fűnyírástól az egész éves kertfenntartásig. Válassza ki, mire van szüksége – minden munkáról részletesen leírom, mit tartalmaz és mikor érdemes elvégezni." />
      <section className="wrap pb-20 md:pb-28">
        <ul className="grid gap-x-12 border-t border-ink/15 md:grid-cols-2">
          {SERVICES.map((s) => (
            <li key={s.slug} className="border-b border-ink/15 py-8 md:py-10">
              <h2 className="font-display text-[1.75rem] leading-tight">
                <Link href={serviceHref(s.slug)} className="group inline-flex items-start gap-2 text-yew decoration-primrose decoration-[3px] underline-offset-[0.2em] hover:underline">
                  {s.name}
                  <ArrowUpRight aria-hidden size={22} className="mt-1.5 flex-none text-lawn" />
                </Link>
              </h2>
              <p className="mt-3 max-w-[50ch] text-ink-soft">{s.lead}</p>
              <ul className="mt-5 flex flex-wrap gap-2">
                {s.included.map((i) => (
                  <li key={i.title} className="rounded-full bg-mist px-3.5 py-1.5 text-[0.9375rem]">{i.title}</li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      </section>
      <ClosingCta title="Nem biztos benne, melyik kell?" text="Nem baj. Írja le a saját szavaival, mi a gond a kerttel, csatoljon egy-két fotót – a többit megbeszéljük." />
    </>
  );
}
