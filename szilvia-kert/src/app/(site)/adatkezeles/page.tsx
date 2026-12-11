import type { Metadata } from "next";
import { ConsentSettings } from "@/components/consent-settings";
import { Missing } from "@/components/missing";
import { PageHeader } from "@/components/page-header";
import { formatPhone, SITE } from "@/config/site";
import { pageMeta } from "@/lib/seo";

export const metadata: Metadata = pageMeta({ title: "Adatkezelési tájékoztató", description: "Tájékoztató arról, milyen adatokat kezel a Silvania kert weboldala és a telefonos kapcsolatfelvétel során.", path: "/adatkezeles", noindex: true });

/**
 * TERVEZET. A szöveg azt írja le, amit a weboldal technikailag ténylegesen tesz: nincs űrlap, nincs adatbázis,
 * nincs e-mail-küldés. Élesítés előtt jogi ellenőrzés és a hiányzó adatok (adatkezelő, tárhely) kitöltése szükséges.
 */
export default function PrivacyPage() {
  const L = SITE.legal;
  const ga = Boolean(process.env.NEXT_PUBLIC_GA4_ID);
  return (
    <>
      <PageHeader crumbs={[{ name: "Adatkezelési tájékoztató", path: "/adatkezeles" }]} title="Adatkezelési tájékoztató" lead="Röviden: a weboldal nem kér és nem tárol Önről személyes adatot. Ha felhív minket, a megadott adatait csak a megbeszélt munkához használjuk." />
      <section className="wrap pb-12 md:pb-16">
        <div className="prose-kert max-w-[68ch]">
          <h2>Ki kezeli az adatait?</h2>
          <p>
            Adatkezelő: {L.operatorName ?? <Missing what="az adatkezelő neve" />}, {L.address ?? <Missing what="székhely / levelezési cím" />}. Telefon: {formatPhone(SITE.phone)}.
          </p>

          <h2>A weboldal használata</h2>
          <p>A weboldalon nincs űrlap, regisztráció vagy hírlevél: a böngészés során nem kérünk és nem tárolunk Önről személyes adatot. A weboldal a működéséhez nem használ sütit, és nem tölt be külső betűtípust vagy térképet.</p>
          <p>Azt, hogy hányan kattintottak a telefonszámra, az oldal névtelenül jelzi a szervernek: ez nem tartalmaz sütit, IP-címet vagy bármilyen, Önhöz köthető azonosítót. A tárhely a szokásos üzemeltetési naplóiban az IP-címet rögzítheti; ennek jogalapja a weboldal biztonságos működtetéséhez fűződő jogos érdek (GDPR 6. cikk (1) bekezdés f) pont).</p>
          {ga ? (
            <>
              <p>Ezen felül – kizárólag az Ön kifejezett hozzájárulásával – Google Analytics méri a látogatottságot (szolgáltató: Google Ireland Limited). Hirdetési célú adatgyűjtés nem történik. A hozzájárulását bármikor módosíthatja vagy visszavonhatja:</p>
              <p><ConsentSettings /></p>
            </>
          ) : null}

          <h2>Telefonos kapcsolatfelvétel</h2>
          <p>Ha felhív minket, a telefonszámát, a nevét, a kert címét és a munkával kapcsolatban elmondottakat az ajánlatadás és a megbeszélt munka elvégzése érdekében kezeljük. Az adatkezelés jogalapja az Ön kérésére történő, szerződéskötést megelőző lépések megtétele, megrendelés esetén a szerződés teljesítése (GDPR 6. cikk (1) bekezdés b) pont).</p>
          <p>Ezeket az adatokat harmadik félnek nem adjuk át. Megrendelés esetén a számlázáshoz szükséges adatokat a számviteli szabályok szerinti ideig őrizzük meg.</p>

          <h2>Kik férnek hozzá a weboldal adataihoz?</h2>
          <ul>
            <li>Tárhelyszolgáltató: {L.hostingProvider ?? <Missing what="tárhelyszolgáltató neve és címe" />}.</li>
          </ul>

          <h2>Az Ön jogai</h2>
          <p>Bármikor kérheti, hogy tájékoztassuk az Önről kezelt adatokról, helyesbítsük vagy töröljük őket – elég egy telefonhívás. Panaszával a Nemzeti Adatvédelmi és Információszabadság Hatósághoz fordulhat (1055 Budapest, Falk Miksa utca 9–11., naih.hu).</p>
        </div>
      </section>
    </>
  );
}
