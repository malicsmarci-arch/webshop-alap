import type { Metadata } from "next";
import Image from "next/image";
import { ClosingCta } from "@/components/closing-cta";
import { PageHeader } from "@/components/page-header";
import { Sprig } from "@/components/sprig";
import { SITE } from "@/config/site";
import { pageMeta } from "@/lib/seo";

export const metadata: Metadata = pageMeta({
  title: `Rólam – ${SITE.owner}, kertgondozás Keszthelyen`,
  description: `Ki gondozza majd a kertjét? ${SITE.owner} Keszthelyen és a Balaton nyugati partján vállal kertgondozást. Így zajlik a közös munka az első üzenettől a rendezett kertig.`,
  path: "/rolam",
});

/**
 * A munkamódszer leírása a vállalt szolgáltatásokból következik.
 * Személyes történet, tapasztalat, végzettség NINCS kitalálva: a bemutatkozó szöveg és a portré
 * a src/config/site.ts `bio` és `portrait` mezőjéből jön, amint Szilvia megadja.
 */
const PRINCIPLES = [
  { title: "Előbb megértem, mit szeretne", text: "Minden kert és minden gazda más. Ezért kérek pár mondatot és néhány fotót: hogy arra adjak ajánlatot, amire Önnek valóban szüksége van." },
  { title: "Azt mondom, amit vállalni tudok", text: "Ha egy munka nem nekem való – például egy nagy fa kivágása –, azt előre megírom, nem a helyszínen derül ki." },
  { title: "Rendet hagyok magam után", text: "A munka része, hogy a nyesedék, a lomb és a gaz nem marad a kert sarkában. Összegyűjtöm, és kérésre elszállítom." },
  { title: "A kert a ritmust diktálja", text: "Mást kér a kert márciusban és mást októberben. A rendszeres gondozásnál mindig az időszerű munkát végzem el." },
];

export default function AboutPage() {
  return (
    <>
      <PageHeader crumbs={[{ name: "Rólam", path: "/rolam" }]} title={`${SITE.owner} vagyok, én gondozom majd a kertjét.`} />

      <section className="wrap grid gap-10 pb-16 md:pb-24 lg:grid-cols-[0.8fr_1.2fr] lg:gap-16">
        {SITE.portrait ? (
          <Image src={SITE.portrait.src} width={SITE.portrait.width} height={SITE.portrait.height} alt={SITE.portrait.alt} priority sizes="(min-width: 1024px) 38vw, 100vw" className="aspect-[4/5] w-full rounded-3xl object-cover" />
        ) : (
          <div className="relative hidden aspect-[4/5] overflow-hidden rounded-3xl bg-mist lg:block" aria-hidden>
            <Sprig seed={3} leaves={11} className="absolute inset-0 m-auto h-[92%] text-yew/45" />
          </div>
        )}
        <div className="max-w-[60ch] space-y-5 text-lg">
          {SITE.bio ? (
            SITE.bio.map((p) => <p key={p}>{p}</p>)
          ) : (
            <>
              <p>Kertészeti szolgáltatásokat nyújtok Keszthelyen és a Balaton nyugati térségében: fűnyírást, sövényvágást, gyommentesítést, kerti takarítást, ültetést és rendszeres kertfenntartást.</p>
              <p>Egyszeri munkára ugyanúgy hívhat, mint egész éves gondozásra. Családi házak, nyaralók és vendégeket fogadó házak kertjeit egyaránt vállalom.</p>
            </>
          )}
        </div>
      </section>

      <section className="bg-mist" aria-labelledby="igy-dolgozom">
        <div className="wrap py-16 md:py-24">
          <h2 id="igy-dolgozom" className="display-2">Így dolgozom</h2>
          <ul className="mt-12 grid gap-x-12 gap-y-10 md:grid-cols-2">
            {PRINCIPLES.map((p) => (
              <li key={p.title} className="border-t-2 border-yew pt-5">
                <h3 className="font-display text-[1.5rem] leading-tight">{p.title}</h3>
                <p className="mt-3 max-w-[52ch] text-ink-soft">{p.text}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <ClosingCta title="Ismerkedjünk meg egy munkával." text="Kezdheti egyetlen fűnyírással vagy sövényvágással. Abból kiderül, jól tudunk-e együtt dolgozni." />
    </>
  );
}
