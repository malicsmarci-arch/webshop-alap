import type { Metadata } from "next";
import { Missing } from "@/components/missing";
import { PageHeader } from "@/components/page-header";
import { SITE } from "@/config/site";
import { CONSENT_VERSION } from "@/lib/quote";
import { pageMeta } from "@/lib/seo";

export const metadata: Metadata = pageMeta({ title: "Adatkezelési tájékoztató", description: "Tájékoztató az ajánlatkérés során megadott személyes adatok és feltöltött fotók kezeléséről.", path: "/adatkezeles", noindex: true });

/**
 * TERVEZET. A szöveg azt írja le, amit a weboldal technikailag ténylegesen tesz.
 * Élesítés előtt jogi ellenőrzés és a hiányzó adatok (adatkezelő, tárhely, megőrzési idő) kitöltése szükséges.
 */
export default function PrivacyPage() {
  const L = SITE.legal;
  const ga = Boolean(process.env.NEXT_PUBLIC_GA4_ID);
  return (
    <>
      <PageHeader crumbs={[{ name: "Adatkezelési tájékoztató", path: "/adatkezeles" }]} title="Adatkezelési tájékoztató" lead="Röviden: csak azt kérem el, ami az ajánlatadáshoz kell, csak erre használom, és kérésére törlöm." />
      <section className="wrap pb-20 md:pb-28">
        <div className="prose-kert max-w-[68ch]">
          <h2>Ki kezeli az adatait?</h2>
          <p>
            Adatkezelő: {L.operatorName ?? <Missing what="az adatkezelő neve" />}, {L.address ?? <Missing what="székhely / levelezési cím" />}. Elérhetőség: {SITE.email ?? <Missing what="e-mail-cím" />}
            {SITE.phone ? `, ${SITE.phone}` : ""}.
          </p>

          <h2>Milyen adatokat kezelek, és miért?</h2>
          <h3>Ajánlatkérés</h3>
          <ul>
            <li>Név, telefonszám, e-mail-cím (ha megadja), a kert települése.</li>
            <li>A kért munka, a kert hozzávetőleges mérete, az Ön által írt leírás.</li>
            <li>Az Ön által feltöltött fotók a kertről.</li>
          </ul>
          <p>Az adatkezelés célja az ajánlat elkészítése és a kapcsolatfelvétel. Jogalapja az Ön hozzájárulása (GDPR 6. cikk (1) bekezdés a) pont), megrendelés esetén a szerződés teljesítése (b) pont).</p>
          <h3>A fotókról</h3>
          <p>A feltöltött képeket a rendszer átméretezi és újrakódolja; ennek során a képfájlba ágyazott adatok – köztük a készítés GPS-helye – törlődnek. A fotók nem nyilvánosak, csak az ajánlatadáshoz használom őket. Kérjük, olyan képet töltsön fel, amelyen más személy nem ismerhető fel.</p>
          <h3>Meg nem szakított kitöltés</h3>
          <p>Ha az űrlapot nem küldi el, a közben feltöltött fotók 48 óra elteltével automatikusan törlődnek. A félig kitöltött űrlap szövege csak az Ön böngészőjében, a lap bezárásáig tárolódik.</p>

          <h2>Meddig őrzöm meg?</h2>
          <p>
            Az ajánlatkérés adatait és fotóit <Missing what="megőrzési idő, pl. az ajánlatadástól számított 12 hónap" /> után törlöm, kivéve, ha megrendelés jön létre: ekkor a számviteli szabályok szerinti ideig őrzöm meg a szükséges adatokat.
          </p>

          <h2>Kik férnek hozzá?</h2>
          <ul>
            <li>Tárhelyszolgáltató: {L.hostingProvider ?? <Missing what="tárhelyszolgáltató neve és címe" />}.</li>
            <li>E-mail-küldő szolgáltató (az ajánlatkérésről szóló értesítés és a visszaigazolás kiküldéséhez): <Missing what="e-mail-szolgáltató, pl. Brevo (Sendinblue SAS)" />.</li>
          </ul>
          <p>Az adatokat harmadik félnek marketingcélból nem adom át.</p>

          <h2>Sütik és látogatottságmérés</h2>
          <p>A weboldal a működéséhez nem használ sütit, és nem tölt be külső betűtípust vagy térképet. Azt, hogy hányan kattintottak például az ajánlatkérés gombra, az oldal saját, névtelen számlálója rögzíti: ez nem tárol sütit, IP-címet vagy bármilyen, Önhöz köthető azonosítót.</p>
          {ga ? <p>Ezen felül – kizárólag az Ön kifejezett hozzájárulásával – Google Analytics méri a látogatottságot. A hozzájárulását a böngésző tárolt adatainak törlésével bármikor visszavonhatja.</p> : null}

          <h2>Az Ön jogai</h2>
          <p>Bármikor kérheti, hogy tájékoztassam az Önről kezelt adatokról, helyesbítsem vagy töröljem őket, és a hozzájárulását is visszavonhatja – elég egy üzenet a fenti elérhetőségek egyikére. Panaszával a Nemzeti Adatvédelmi és Információszabadság Hatósághoz fordulhat (1055 Budapest, Falk Miksa utca 9–11., naih.hu).</p>

          <p className="text-[0.9375rem] text-ink-soft">A tájékoztató változata: {CONSENT_VERSION}.</p>
        </div>
      </section>
    </>
  );
}
