import type { Metadata } from "next";
import { ConsentSettings } from "@/components/consent-settings";
import { Missing } from "@/components/missing";
import { PageHeader } from "@/components/page-header";
import { SITE } from "@/config/site";
import { CONSENT_VERSION } from "@/lib/quote";
import { pageMeta } from "@/lib/seo";
import { retentionMonths } from "@/server/env";

export const metadata: Metadata = pageMeta({ title: "Adatkezelési tájékoztató", description: "Tájékoztató az ajánlatkérés során megadott személyes adatok és feltöltött fotók kezeléséről.", path: "/adatkezeles", noindex: true });

// futásidőben készül, hogy a megőrzési idő mindig a ténylegesen beállított értéket mutassa
export const dynamic = "force-dynamic";

/**
 * TERVEZET. A szöveg azt írja le, amit a weboldal technikailag ténylegesen tesz.
 * Élesítés előtt jogi ellenőrzés és a hiányzó adatok (adatkezelő, tárhely, megőrzési idő) kitöltése szükséges.
 */
export default function PrivacyPage() {
  const L = SITE.legal;
  const ga = Boolean(process.env.NEXT_PUBLIC_GA4_ID);
  const months = retentionMonths();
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
            Az ajánlatkérés adatait és fotóit a beérkezéstől számított {months ? <strong>{months} hónap</strong> : <Missing what="megőrzési idő (QUOTE_RETENTION_MONTHS)" />} elteltével a rendszer automatikusan törli. Kivétel, ha megrendelés jön létre: ekkor a szerződéshez és a számviteli kötelezettségekhez szükséges adatokat az előírt ideig őrzöm meg.
          </p>
          <p>Az ajánlatkérésről e-mail-értesítést kapok, amely a megadott adatokat és a fotókat is tartalmazza. Ezeket a leveleket a postafiókomból a fenti megőrzési idő letelte után szintén törlöm.</p>

          <h2>Kik férnek hozzá?</h2>
          <ul>
            <li>Tárhelyszolgáltató: {L.hostingProvider ?? <Missing what="tárhelyszolgáltató neve és címe" />}.</li>
            <li>E-mail-küldő szolgáltató (az ajánlatkérésről szóló értesítés és a visszaigazolás kiküldéséhez): <Missing what="e-mail-szolgáltató, pl. Brevo (Sendinblue SAS)" />.</li>
          </ul>
          <p>Az adatokat harmadik félnek marketingcélból nem adom át.</p>

          <h2>Sütik és látogatottságmérés</h2>
          <p>A weboldal a működéséhez nem használ sütit, és nem tölt be külső betűtípust vagy térképet. Azt, hogy hányan kattintottak például az ajánlatkérés gombra, az oldal saját, névtelen számlálója rögzíti: ez nem tárol sütit, IP-címet vagy bármilyen, Önhöz köthető azonosítót.</p>
          {ga ? (
            <>
              <p>Ezen felül – kizárólag az Ön kifejezett hozzájárulásával – Google Analytics méri a látogatottságot (szolgáltató: Google Ireland Limited). Hirdetési célú adatgyűjtés nem történik. A hozzájárulását bármikor módosíthatja vagy visszavonhatja:</p>
              <p><ConsentSettings /></p>
            </>
          ) : null}

          <h2>Visszaélések elleni védelem és naplózás</h2>
          <p>Az űrlap és a belépés túlterhelés és visszaélés elleni védelméhez a rendszer rövid ideig (legfeljebb egy óráig) számolja az egy címről érkező kéréseket. Ehhez nem az IP-címet, hanem annak visszafejthetetlen kivonatát tárolja, amelyet az időablak lejárta után töröl. A tárhely a szokásos üzemeltetési naplóiban az IP-címet is rögzítheti; ennek jogalapja a weboldal biztonságos működtetéséhez fűződő jogos érdek (GDPR 6. cikk (1) bekezdés f) pont).</p>

          <h2>Az Ön jogai</h2>
          <p>Bármikor kérheti, hogy tájékoztassam az Önről kezelt adatokról, helyesbítsem vagy töröljem őket, és a hozzájárulását is visszavonhatja – elég egy üzenet a fenti elérhetőségek egyikére. Panaszával a Nemzeti Adatvédelmi és Információszabadság Hatósághoz fordulhat (1055 Budapest, Falk Miksa utca 9–11., naih.hu).</p>

          <p className="text-[0.9375rem] text-ink-soft">A tájékoztató változata: {CONSENT_VERSION}.</p>
        </div>
      </section>
    </>
  );
}
