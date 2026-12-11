import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { ClosingCta } from "@/components/closing-cta";
import { PageHeader } from "@/components/page-header";
import { GROUPS, SERVICES, serviceHref } from "@/content/services";
import { pageMeta } from "@/lib/seo";

export const metadata: Metadata = pageMeta({
  title: "Kertészeti szolgáltatások Keszthelyen és környékén",
  description: "Fűnyírás, sövénynyírás, fűkaszálás, gyepfelújítás, metszés, kertrendezés és kertépítés Keszthelyen és a Balaton nyugati partján. Nézze meg, miben segíthetünk.",
  path: "/szolgaltatasok",
});

export default function ServicesPage() {
  return (
    <>
      <PageHeader crumbs={[{ name: "Szolgáltatások", path: "/szolgaltatasok" }]} title="Kertészeti szolgáltatások" lead="Egyetlen fűnyírástól az egész éves kertfenntartásig és az új kert kialakításáig." />
      {(Object.keys(GROUPS) as (keyof typeof GROUPS)[]).map((key) => (
        <section key={key} className="wrap pb-10 md:pb-14" aria-labelledby={`csoport-${key}`}>
          <h2 id={`csoport-${key}`} className="display-3 text-yew">{GROUPS[key].name}</h2>
          <p className="mt-2 max-w-[60ch] text-ink-soft">{GROUPS[key].lead}</p>
          <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {SERVICES.filter((s) => s.group === key).map((s) => (
              <li key={s.slug}>
                <Link href={serviceHref(s.slug)} className="group flex h-full flex-col overflow-hidden rounded-2xl bg-white/80 ring-1 ring-line hover:bg-white">
                  <Image src={s.image} alt="" placeholder="blur" sizes="(min-width: 1024px) 30vw, (min-width: 640px) 46vw, 100vw" className="aspect-[16/9] w-full object-cover" />
                  <span className="flex flex-1 flex-col p-5">
                    <span className="flex items-start justify-between gap-3 font-display text-xl font-semibold text-yew">
                      {s.name}
                      <ArrowUpRight aria-hidden size={19} className="mt-0.5 flex-none text-lawn transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
                    </span>
                    <span className="mt-2 text-[0.9375rem] text-ink-soft">{s.summary}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
      <ClosingCta title="Nem biztos benne, mire van szükség?" text="Hívjon, megnézzük a kertet a helyszínen, és megmondjuk, mit javaslunk." />
    </>
  );
}
