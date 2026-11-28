import type { Metadata } from "next";
import { ArrowRight, BadgePercent, Building2, ClipboardCheck, Store, Truck, Users, Warehouse, Zap } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { Breadcrumbs } from "@/components/ui/misc";
import { getCurrentUser } from "@/server/auth/session";
import { partnerContextOf } from "@/server/auth/guards";
import { DivisionTag } from "@/components/brand/logo";
import { divisionName } from "@/config/brand";

export const metadata: Metadata = {
  title: { absolute: `Partnerprogram cégeknek és viszonteladóknak – ${divisionName("pro")}` },
  description: "B2B partnerprogram: partneri árlista, gyorsrendelés cikkszám alapján, több ügyintéző egy céges fiókban.",
  alternates: { canonical: "/partnereknek" },
};

const AUDIENCE = [
  { icon: Store, t: "Cégek, vállalkozások", d: "Rendszeres utánrendelés a teljes kínálatból, partneri áron." },
  { icon: Users, t: "Egyéni vállalkozók", d: "Nettó partneri árak, gyors újrarendelés cikkszám alapján." },
  { icon: Building2, t: "Intézmények", d: "Nagyobb tételek, átutalásos fizetés jóváhagyás után." },
  { icon: Warehouse, t: "Viszonteladók", d: "Partneri árlista a teljes kínálatra, cikkszám alapú gyorsrendelés." },
];

const BENEFITS = [
  { icon: BadgePercent, t: "Partneri árlista", d: "Jóváhagyás után a webshopban a partneri árakat látja, nettó árként." },
  { icon: Zap, t: "Gyorsrendelés", d: "Cikkszám + mennyiség soronként – akár táblázatból bemásolva – egyenesen a kosárba." },
  { icon: Users, t: "Több ügyintéző", d: "Adminisztrátor, beszerző és megtekintő szerepkörök – mindenki csak azt teheti, amit kell." },
  { icon: Truck, t: "Gyors szállítás", d: "Csomagpontra vagy házhoz; nagyobb tételnél egyedi szállítási ajánlat." },
  { icon: ClipboardCheck, t: "Fizetési feltételek", d: "Jóváhagyott partnereknek egyedileg megállapított átutalási határidő is adható." },
];

export default async function PartnersPage() {
  const user = await getCurrentUser();
  const approved = !!partnerContextOf(user);
  const cta = approved ? { href: "/partner", label: "Partneri portál" } : user?.kind === "PARTNER" ? { href: "/partner", label: "Regisztráció állapota" } : { href: "/partnereknek/regisztracio", label: "Partneri regisztráció" };
  return (
    <>
      <section className="border-b border-line">
        <div className="container-page grid gap-10 py-10 md:py-16 lg:grid-cols-[1.2fr_1fr] lg:items-end">
          <div className="animate-fade-up space-y-6">
            <Breadcrumbs items={[{ label: "Kezdőlap", href: "/" }, { label: "Partnereknek" }]} />
            <DivisionTag division="pro" className="text-muted" />
            <h1 className="text-[2.4rem] leading-[1.08] md:text-6xl">Szakembereknek, <em className="font-normal text-oak-dark not-italic">projektre szabva</em>.</h1>
            <p className="max-w-xl text-lg leading-relaxed text-muted">Partneri árak, gyorsrendelés, cégszintű projektek és ajánlatok – asztalosoknak, belsőépítészeknek, kivitelezőknek és viszonteladóknak.</p>
            <div className="flex flex-wrap gap-3">
              <ButtonLink href={cta.href} size="lg">{cta.label} <ArrowRight className="size-4" aria-hidden /></ButtonLink>
              {!user && <ButtonLink href="/belepes?next=/partner" size="lg" variant="outline">Belépés partnerként</ButtonLink>}
            </div>
          </div>
          <div className="rounded-[var(--radius-xl)] border border-line bg-oak-light/50 p-6 md:p-8">
            <p className="eyebrow">Röviden</p>
            <dl className="mt-4 grid grid-cols-2 gap-5 text-sm">
              <div><dt className="text-muted">Regisztráció</dt><dd className="mt-0.5 font-medium">Ingyenes, online</dd></div>
              <div><dt className="text-muted">Jóváhagyás</dt><dd className="mt-0.5 font-medium">Cégadat-ellenőrzés után</dd></div>
              <div><dt className="text-muted">Árak</dt><dd className="mt-0.5 font-medium">Egyedi partneri árlista</dd></div>
              <div><dt className="text-muted">Rendelés</dt><dd className="mt-0.5 font-medium">Gyorsrendelés cikkszám alapján</dd></div>
            </dl>
          </div>
        </div>
      </section>

      <section className="container-page py-14 md:py-20" aria-labelledby="kinek">
        <p className="eyebrow">Kinek szól?</p>
        <h2 id="kinek" className="mt-2 mb-8 text-3xl md:text-4xl">Akikkel együtt dolgozunk</h2>
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {AUDIENCE.map(({ icon: Icon, t, d }) => (
            <li key={t} className="rounded-[var(--radius-lg)] border border-line bg-white/70 p-5">
              <Icon className="size-5 text-oak-dark" aria-hidden />
              <h3 className="mt-3 text-lg">{t}</h3>
              <p className="mt-1 text-sm leading-relaxed text-muted">{d}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className="bg-ink text-paper">
        <div className="container-page py-14 md:py-20">
          <p className="eyebrow text-oak-light">Előnyök</p>
          <h2 className="mt-2 mb-10 text-3xl md:text-4xl">Mit kap partnerként?</h2>
          <ul className="grid gap-x-10 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
            {BENEFITS.map(({ icon: Icon, t, d }) => (
              <li key={t} className="space-y-2">
                <Icon className="size-5 text-oak" aria-hidden />
                <h3 className="text-xl">{t}</h3>
                <p className="text-sm leading-relaxed text-paper/70">{d}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="container-page py-14 md:py-20" aria-labelledby="jovahagyas">
        <div className="grid gap-10 lg:grid-cols-[1fr_1.3fr]">
          <div className="space-y-3">
            <p className="eyebrow">Jóváhagyás</p>
            <h2 id="jovahagyas" className="text-3xl md:text-4xl">Hogyan működik?</h2>
            <p className="text-muted">A partneri árak üzleti célú vásárlásra szólnak, ezért minden regisztrációt munkatársunk ellenőriz.</p>
          </div>
          <ol className="space-y-4">
            {[
              ["Regisztráció", "Megadja a cégadatokat (adószám, számlázási cím) és a kapcsolattartó fiókját."],
              ["Ellenőrzés", "Munkatársunk ellenőrzi a cégadatokat, és szükség esetén felveszi Önnel a kapcsolatot. Addig a webshopban lakossági árakat lát."],
              ["Jóváhagyás", "Jóváhagyáskor hozzárendeljük a partneri árlistát és a fizetési feltételeket – erről e-mailben értesítjük."],
              ["Partneri portál", "Belépés után elérhető az árlista, a gyorsrendelés, a projektek és az ügyintézők kezelése."],
            ].map(([t, d], i) => (
              <li key={t} className="flex gap-4 rounded-[var(--radius-lg)] border border-line bg-white/70 p-5">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-ink text-sm text-paper tabular">{i + 1}</span>
                <div><p className="font-medium">{t}</p><p className="mt-1 text-sm text-muted">{d}</p></div>
              </li>
            ))}
          </ol>
        </div>
        <div className="mt-12 flex justify-center"><ButtonLink href={cta.href} size="lg">{cta.label} <ArrowRight className="size-4" aria-hidden /></ButtonLink></div>
      </section>
    </>
  );
}
