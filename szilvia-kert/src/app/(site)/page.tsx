import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight, Check } from "lucide-react";
import { AreaMap } from "@/components/area-map";
import { ClosingCta } from "@/components/closing-cta";
import { CtaPair, QuoteButton } from "@/components/cta";
import { FaqList } from "@/components/faq-list";
import { GardenYear } from "@/components/garden-year";
import { JsonLd } from "@/components/json-ld";
import { Sprig } from "@/components/sprig";
import { SITE } from "@/config/site";
import { AREAS } from "@/content/areas";
import { CALENDAR, currentMonthIndex } from "@/content/calendar";
import { FAQ } from "@/content/faq";
import { GALLERY } from "@/content/gallery";
import { SERVICES, serviceHref } from "@/content/services";
import { faqSchema, pageMeta } from "@/lib/seo";

// A főoldal óránként újragenerálódik, így a „most időszerű” rész mindig az aktuális hónapot mutatja.
export const revalidate = 3600;

export const metadata: Metadata = pageMeta({
  title: `Kertgondozás Keszthely és környéke – ${SITE.name}`,
  absoluteTitle: true,
  description: "Kertész Keszthelyen és a Balaton nyugati partján: fűnyírás, sövényvágás, gyomlálás, kerti takarítás és rendszeres kertfenntartás. Kérjen ajánlatot fotóval, pár perc alatt.",
  path: "/",
});

const STEPS = [
  { title: "Leírja és lefotózza", text: "Három rövid lépésben megadja, mire van szüksége. Néhány fotó a kertről többet mond minden leírásnál." },
  { title: "Egyeztetünk", text: "Átnézem, amit küldött, és jelentkezem az ajánlattal vagy egy-két pontosító kérdéssel. Ha kell, megnézem a kertet a helyszínen." },
  { title: "Elvégzem a munkát", text: "A megbeszélt időpontban jövök. A nyesedéket, lombot, gazt összegyűjtöm, és kérésre elszállítom." },
];

const PROMISES = [
  "Egyszeri munkára is hívhat, nem csak rendszeres gondozásra",
  "Fotók alapján kap ajánlatot, hosszú levelezés nélkül",
  "A zöldhulladék nem marad Önnél: összegyűjtöm és elviszem",
  "Helyben dolgozom: Keszthely és a Balaton nyugati partja",
];

export default function HomePage() {
  const monthIndex = currentMonthIndex();
  const month = CALENDAR[monthIndex];

  return (
    <>
      <JsonLd data={faqSchema(FAQ)} />

      {/* 1. Hero – értékajánlat, cselekvés, és az, ami MOST időszerű a kertben */}
      <section className="relative overflow-hidden bg-yew text-white">
        <Sprig className="pointer-events-none absolute -right-28 top-4 h-[38rem] text-white/[0.07] sm:right-0 sm:text-white/[0.12] lg:right-[36%] lg:h-[44rem]" />
        <div className="wrap relative grid gap-12 pb-14 pt-10 md:pb-20 md:pt-16 lg:grid-cols-[1.25fr_0.75fr] lg:items-end lg:gap-16 lg:pb-24 lg:pt-24">
          <div>
            <h1 className="display-1 max-w-[13ch]">Rendben tartom a kertjét, hogy Önnek ne legyen vele gondja.</h1>
            <p className="lead mt-6 max-w-[40ch] text-white/85">
              Kertgondozás Keszthelyen és a Balaton nyugati partján: fűnyírás, sövényvágás, gyomlálás, kerti takarítás. Egyszeri munkára vagy egész évre.
            </p>
            <CtaPair place="hero" className="mt-9" />
            <p className="mt-4 text-[0.9375rem] text-white/70">Három rövid lépés, fotót is csatolhat. Nem jár kötelezettséggel.</p>
          </div>

          <aside aria-labelledby="most-idoszeru" className="rounded-3xl bg-paper p-6 text-ink sm:p-7">
            <p className="text-[0.9375rem] font-semibold text-lawn">{month.name} a kertben</p>
            <h2 id="most-idoszeru" className="mt-2 font-display text-[1.625rem] leading-[1.15]">
              {month.headline}
            </h2>
            <ul className="mt-5 divide-y divide-line border-y border-line">
              {month.tasks.map((t) => (
                <li key={t.label}>
                  <Link href={serviceHref(t.service)} className="group flex items-center justify-between gap-3 py-3.5 font-medium">
                    {t.label}
                    <ArrowUpRight aria-hidden size={18} className="flex-none text-lawn transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
                  </Link>
                </li>
              ))}
            </ul>
          </aside>
        </div>
      </section>

      {/* 2. Szolgáltatások az ügyfél helyzetéből kiindulva */}
      <section className="wrap py-20 md:py-28" aria-labelledby="helyzetek">
        <div className="grid gap-6 lg:grid-cols-[0.8fr_1.2fr] lg:gap-16">
          <div className="lg:sticky lg:top-28 lg:self-start">
            <h2 id="helyzetek" className="display-2">Melyik az Ön kertje?</h2>
            <p className="lead mt-5 max-w-[34ch] text-ink-soft">Válassza ki, ami a leginkább ismerős – megmutatom, mit tudok vele kezdeni.</p>
            <Link href="/szolgaltatasok" className="link mt-6 inline-block">Minden szolgáltatás egy helyen</Link>
          </div>
          <ul className="border-t border-ink/15">
            {SERVICES.map((s) => (
              <li key={s.slug} className="border-b border-ink/15">
                <Link href={serviceHref(s.slug)} className="group grid gap-x-6 gap-y-2 py-7 sm:grid-cols-[1fr_auto] sm:items-center md:py-9">
                  <span>
                    <span className="block font-display text-[1.625rem] leading-[1.12] tracking-[-0.015em] text-yew decoration-primrose decoration-[3px] underline-offset-[0.2em] group-hover:underline md:text-[2.125rem]">{s.situation}</span>
                    <span className="mt-2.5 block max-w-[52ch] text-ink-soft">{s.answer}</span>
                  </span>
                  <span className="flex items-center gap-1.5 text-[0.9375rem] font-semibold text-lawn sm:justify-self-end">
                    {s.name}
                    <ArrowUpRight aria-hidden size={18} className="flex-none transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* 3. Hogyan zajlik – valódi sorrend, ezért számozott */}
      <section className="bg-mist" aria-labelledby="folyamat">
        <div className="wrap py-20 md:py-28">
          <h2 id="folyamat" className="display-2 max-w-[18ch]">Az első üzenettől a rendezett kertig</h2>
          <ol className="mt-12 grid gap-10 md:grid-cols-3 md:gap-8">
            {STEPS.map((s, i) => (
              <li key={s.title} className="relative border-t-2 border-yew pt-6">
                <span aria-hidden className="font-display text-6xl leading-none text-yew/25">{i + 1}</span>
                <h3 className="mt-3 font-display text-2xl">{s.title}</h3>
                <p className="mt-3 max-w-[38ch] text-ink-soft">{s.text}</p>
              </li>
            ))}
          </ol>
          <div className="mt-12" data-track-place="folyamat">
            <QuoteButton>Elkezdem az ajánlatkérést</QuoteButton>
          </div>
        </div>
      </section>

      {/* 4. Rendszeres fenntartás – a kert éve */}
      <section className="wrap py-20 md:py-28" aria-labelledby="kert-eve">
        <div className="grid gap-6 lg:grid-cols-[1fr_1fr] lg:items-end lg:gap-16">
          <h2 id="kert-eve" className="display-2 max-w-[15ch]">A kertben minden hónapban van teendő.</h2>
          <div>
            <p className="lead text-ink-soft">
              Ezért éri meg a rendszeres kertfenntartás: megbeszélt időközönként jövök, és mindig azt végzem el, ami éppen időszerű. Önnek nem kell fejben tartania, mikor minek van az ideje.
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3" data-track-place="kert-eve">
              <QuoteButton service="fenntartas" className="btn-dark !shadow-none">Rendszeres gondozást kérek</QuoteButton>
              <Link href={serviceHref("rendszeres-kertfenntartas")} className="link">Hogyan működik?</Link>
            </div>
          </div>
        </div>
        <div className="mt-12">
          <GardenYear current={monthIndex} />
        </div>
      </section>

      {/* 5. Szolgáltatási terület */}
      <section className="bg-yew text-white" aria-labelledby="terulet">
        <div className="wrap grid gap-10 py-20 md:py-28 lg:grid-cols-2 lg:items-center lg:gap-16">
          <div>
            <h2 id="terulet" className="display-2 max-w-[14ch]">Keszthelytől Balatongyörökig</h2>
            <p className="lead mt-5 max-w-[40ch] text-white/85">A Balaton nyugati partján és a környező településeken dolgozom. Családi házak, nyaralók és apartmanok kertjeit egyaránt vállalom.</p>
            <ul className="mt-7 flex flex-wrap gap-2.5">
              {AREAS.map((a) => (
                <li key={a.slug}>
                  <Link href={`/szolgaltatasi-terulet#${a.slug}`} className="inline-block rounded-full border border-white/30 px-4 py-2 font-medium hover:bg-white/10">{a.name}</Link>
                </li>
              ))}
            </ul>
            <p className="mt-6 text-white/75">
              Máshol van a kertje?{" "}
              <Link href="/ajanlatkeres" data-quote-cta className="font-semibold text-primrose underline underline-offset-4">Írja meg a települést</Link>, és jelzem, vállalom-e.
            </p>
          </div>
          <AreaMap tone="dark" className="w-full" />
        </div>
      </section>

      {/* 6. Ki fog a kertjében dolgozni */}
      <section className="wrap py-20 md:py-28" aria-labelledby="bemutatkozas">
        <div className="grid gap-10 lg:grid-cols-[0.85fr_1.15fr] lg:items-center lg:gap-16">
          {SITE.portrait ? (
            <Image src={SITE.portrait.src} width={SITE.portrait.width} height={SITE.portrait.height} alt={SITE.portrait.alt} sizes="(min-width: 1024px) 40vw, 100vw" className="aspect-[4/5] w-full rounded-3xl object-cover" />
          ) : (
            <div className="relative hidden aspect-[4/5] overflow-hidden rounded-3xl bg-mist lg:block" aria-hidden>
              <Sprig seed={3} leaves={11} className="absolute inset-0 m-auto h-[92%] text-yew/45" />
            </div>
          )}
          <div>
            <h2 id="bemutatkozas" className="display-2">{SITE.owner} vagyok, én gondozom majd a kertjét.</h2>
            {SITE.bio ? (
              <p className="lead mt-5 max-w-[48ch] text-ink-soft">{SITE.bio[0]}</p>
            ) : (
              <p className="lead mt-5 max-w-[48ch] text-ink-soft">Keszthelyen és a Balaton nyugati partján gondozok kerteket. Akkor jó a munkám, ha Ön kimegy a kertbe, és csak annyi dolga van, hogy leüljön.</p>
            )}
            <ul className="mt-8 space-y-3.5">
              {PROMISES.map((p) => (
                <li key={p} className="flex items-start gap-3">
                  <span className="mt-0.5 grid size-6 flex-none place-items-center rounded-full bg-primrose">
                    <Check aria-hidden size={15} strokeWidth={3} />
                  </span>
                  {p}
                </li>
              ))}
            </ul>
            <Link href="/rolam" className="link mt-8 inline-block">Így dolgozom</Link>
          </div>
        </div>
      </section>

      {/* 7. Valódi munkák – csak ha van feltöltött referencia */}
      {GALLERY.length > 0 && (
        <section className="bg-mist" aria-labelledby="munkaim">
          <div className="wrap py-20 md:py-28">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <h2 id="munkaim" className="display-2">Kertek, ahol már jártam</h2>
              <Link href="/referenciak" className="link">Minden munka</Link>
            </div>
            <ul className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {GALLERY.slice(0, 3).map((g) => (
                <li key={g.id}>
                  <Link href="/referenciak" className="group block">
                    <Image src={g.after.src} width={g.after.width} height={g.after.height} alt={g.after.alt} sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw" className="aspect-[4/3] w-full rounded-2xl object-cover" />
                    <span className="mt-3 block font-semibold group-hover:underline">{g.title}</span>
                    {g.town && <span className="block text-[0.9375rem] text-ink-soft">{g.town}</span>}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      {/* 8. Gyakori kérdések */}
      <section className={GALLERY.length > 0 ? "" : "bg-mist"} aria-labelledby="gyik">
        <div className="wrap grid gap-8 py-20 md:py-28 lg:grid-cols-[0.7fr_1.3fr] lg:gap-16">
          <h2 id="gyik" className="display-2">Amit a legtöbben megkérdeznek</h2>
          <FaqList items={FAQ} />
        </div>
      </section>

      <ClosingCta />
    </>
  );
}
