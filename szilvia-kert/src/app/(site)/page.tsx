import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight, Award, CalendarCheck, Check, MapPin, Sprout } from "lucide-react";
import heroImage from "@/assets/hero-balaton.jpg";
import whyImage from "@/assets/kasvirag.jpg";
import { AreaMap } from "@/components/area-map";
import { ClosingCta } from "@/components/closing-cta";
import { PhoneButton } from "@/components/cta";
import { formatPhone, SITE, STRENGTHS } from "@/config/site";
import { AREAS } from "@/content/areas";
import { CALENDAR, currentMonthIndex } from "@/content/calendar";
import { serviceBySlug, serviceHref, TILES } from "@/content/services";
import { pageMeta } from "@/lib/seo";

// A főoldal óránként újragenerálódik, így a szezonális rész mindig az aktuális hónapot mutatja.
export const revalidate = 3600;

export const metadata: Metadata = pageMeta({
  title: `Kertfenntartás és kertépítés Keszthely – ${SITE.name}`,
  absoluteTitle: true,
  description: "Kertész Keszthelyen és a Balaton nyugati partján: fűnyírás, sövénynyírás, gyepfelújítás, metszés, kertrendezés és kertépítés. Közel 20 év tapasztalat. Hívjon!",
  path: "/",
});

const ICONS = [Award, Sprout, MapPin, CalendarCheck];

const STEPS = [
  { title: "Felhív minket", text: "Röviden elmondja, miben segíthetünk, és egyeztetünk egy időpontot." },
  { title: "Megnézzük a kertet", text: "Minden munkát megnézünk a helyszínen – így pontos ajánlatot adunk." },
  { title: "Elvégezzük a munkát", text: "A megbeszélt időpontban jövünk, a zöldhulladékot igény szerint elszállítjuk." },
];

export default function HomePage() {
  const month = CALENDAR[currentMonthIndex()];
  const build = serviceBySlug("kertepites")!;
  const care = serviceBySlug("rendszeres-kertfenntartas")!;

  return (
    <>
      {/* 1. Hero: kép, értékajánlat, telefonszám */}
      <section className="relative isolate overflow-hidden bg-yew text-white">
        <Image src={heroImage} alt="Virágzó évelőágyás díszfüvekkel, háttérben a Balaton (illusztráció)" priority placeholder="blur" fill sizes="100vw" className="-z-10 object-cover object-[65%_center]" />
        <div className="absolute inset-0 -z-10 bg-gradient-to-r from-yew-deep/90 via-yew-deep/65 to-yew-deep/10" aria-hidden />
        <div className="wrap py-14 md:py-20 lg:py-24" data-track-place="hero">
          <h1 className="display-1 max-w-[14ch]">
            Gondozott, élhető kert <span className="script block text-[1.15em] font-semibold leading-none text-primrose">egész évben</span>
          </h1>
          <p className="lead mt-4 max-w-[38ch] text-white/90">Kertfenntartás, kertépítés és szakszerű kertgondozás Keszthelyen és a Balaton környékén.</p>
          <div className="mt-7 flex flex-col gap-3 xs:flex-row xs:flex-wrap">
            <PhoneButton label={`Hívjon: ${formatPhone(SITE.phone)}`} />
            <Link href="/szolgaltatasok" className="btn btn-outline">Szolgáltatásaink</Link>
          </div>
        </div>
      </section>

      {/* 2. A hat kiemelt szolgáltatás */}
      <section className="wrap section" aria-labelledby="szolgaltatasok">
        <h2 id="szolgaltatasok" className="display-2">Miben segíthetünk?</h2>
        <ul className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-4">
          {TILES.map((s) => (
            <li key={s.slug}>
              <Link href={serviceHref(s.slug)} className="group block overflow-hidden rounded-2xl bg-white/80 ring-1 ring-line hover:bg-white">
                <Image src={s.image} alt="" placeholder="blur" sizes="(min-width: 768px) 30vw, 46vw" className="aspect-[4/3] w-full object-cover" />
                <span className="flex items-center justify-between gap-2 p-3.5 font-display text-[1.0625rem] font-semibold leading-snug text-yew md:p-4 md:text-lg">
                  {s.short}
                  <ArrowUpRight aria-hidden size={18} className="hidden flex-none text-lawn transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 sm:block" />
                </span>
              </Link>
            </li>
          ))}
        </ul>
        <ul className="mt-3 grid gap-3 md:mt-4 md:grid-cols-2 md:gap-4">
          {[build, care].map((s) => (
            <li key={s.slug}>
              <Link href={serviceHref(s.slug)} className="group flex h-full items-center justify-between gap-4 rounded-2xl bg-yew p-5 text-white hover:bg-yew-soft">
                <span>
                  <span className="block font-display text-xl font-semibold">{s.name}</span>
                  <span className="mt-1 block text-[0.9375rem] text-white/80">{s.summary}</span>
                </span>
                <ArrowUpRight aria-hidden size={22} className="flex-none text-primrose transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
              </Link>
            </li>
          ))}
        </ul>
      </section>

      {/* 3. Miért minket + hogyan zajlik */}
      <section className="bg-mist" aria-labelledby="miert">
        <div className="wrap section grid gap-8 lg:grid-cols-[0.8fr_1.2fr] lg:items-center lg:gap-12">
          <Image src={whyImage} alt="Virágzó kasvirág és levendula (illusztráció)" placeholder="blur" sizes="(min-width: 1024px) 36vw, 100vw" className="hidden aspect-[4/3] w-full rounded-3xl object-cover lg:block" />
          <div>
            <h2 id="miert" className="display-2">Miért a {SITE.name}?</h2>
            <ul className="mt-6 grid grid-cols-2 gap-x-5 gap-y-6 sm:grid-cols-4">
              {STRENGTHS.map((p, i) => {
                const Icon = ICONS[i];
                return (
                  <li key={p.title}>
                    <Icon aria-hidden size={30} strokeWidth={1.6} className="text-lawn" />
                    <p className="mt-2 font-display text-lg font-semibold leading-tight">{p.title}</p>
                    <p className="mt-1 text-[0.9375rem] text-ink-soft">{p.text}</p>
                  </li>
                );
              })}
            </ul>
            <ol className="mt-8 grid gap-4 border-t border-line pt-6 sm:grid-cols-3">
              {STEPS.map((s, i) => (
                <li key={s.title} className="flex gap-3 sm:block">
                  <span aria-hidden className="grid size-8 flex-none place-items-center rounded-full bg-yew font-display font-semibold text-white">{i + 1}</span>
                  <span>
                    <span className="block font-semibold sm:mt-2">{s.title}</span>
                    <span className="block text-[0.9375rem] text-ink-soft">{s.text}</span>
                  </span>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </section>

      {/* 4. Aktuális szezonális munkák */}
      <section className="wrap section" aria-labelledby="szezon">
        <div className="grid gap-6 rounded-3xl bg-white/80 p-6 ring-1 ring-line md:grid-cols-[0.9fr_1.1fr] md:items-center md:gap-10 md:p-8">
          <div>
            <p className="font-semibold text-lawn">{month.name}</p>
            <h2 id="szezon" className="display-3 mt-1">Aktuális szezonális munkák</h2>
            <div className="mt-5" data-track-place="szezon">
              <PhoneButton variant="dark" label={`Hívjon: ${formatPhone(SITE.phone)}`} />
            </div>
          </div>
          <ul className="space-y-2.5">
            {month.tasks.map((t) => (
              <li key={t.label}>
                <Link href={serviceHref(t.service)} className="group flex items-center gap-3 font-medium underline-offset-4 hover:underline">
                  <Check aria-hidden size={20} strokeWidth={2.6} className="flex-none text-lawn" />
                  {t.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* 5. Szolgáltatási terület */}
      <section className="bg-yew text-white" aria-labelledby="terulet">
        <div className="wrap section grid gap-8 lg:grid-cols-2 lg:items-center lg:gap-12">
          <div>
            <h2 id="terulet" className="display-2">Keszthelytől Balatongyörökig</h2>
            <p className="lead mt-3 max-w-[42ch] text-white/85">A Balaton nyugati partján és a környező településeken dolgozunk: családi kertek, nyaralók, társasházak és cégek zöldterületein.</p>
            <ul className="mt-5 flex flex-wrap gap-2">
              {AREAS.map((a) => (
                <li key={a.slug}>
                  <Link href={`/szolgaltatasi-terulet#${a.slug}`} className="inline-block rounded-full border border-white/30 px-4 py-2 font-medium hover:bg-white/10">{a.name}</Link>
                </li>
              ))}
            </ul>
          </div>
          <AreaMap tone="dark" className="w-full" />
        </div>
      </section>

      <ClosingCta />
    </>
  );
}
