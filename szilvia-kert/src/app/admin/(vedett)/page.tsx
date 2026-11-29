import Link from "next/link";
import { after } from "next/server";
import type { QuoteStatus } from "@prisma/client";
import { dateTime, STATUS_LABEL, STATUS_STYLE } from "@/components/admin/labels";
import { serviceLabel } from "@/lib/quote";
import { requireAdmin } from "@/server/admin-auth";
import { db } from "@/server/db";
import { configIssues } from "@/server/env";
import { retryFailedNotifications, undeliveredNotificationCount } from "@/server/quotes";

const EVENT_LABEL: Record<string, string> = {
  quote_cta_click: "Kattintás ajánlatkérő gombra",
  quote_open: "Ajánlatkérő megnyitása",
  quote_start: "Kitöltés megkezdése",
  quote_submit: "Elküldött ajánlatkérés",
  phone_click: "Kattintás telefonszámra",
  email_click: "Kattintás e-mail-címre",
  photo_upload: "Feltöltött fotó",
  service_view: "Szolgáltatásoldal megtekintése",
};

export default async function AdminInbox({ searchParams }: { searchParams: Promise<{ allapot?: string }> }) {
  // Az ellenőrzés az OLDALBAN van, nem csak a layoutban: részleges (RSC) lekérésnél a Next.js a layoutot kihagyhatja.
  await requireAdmin();
  const filter = (await searchParams).allapot as QuoteStatus | undefined;
  // `Object.hasOwn`: az `in` az örökölt neveket (pl. "toString") is érvényes állapotnak fogadná el
  const where = filter && Object.hasOwn(STATUS_LABEL, filter) ? { status: filter } : { status: { not: "SPAM" as QuoteStatus } };
  const activeFilter = filter && Object.hasOwn(STATUS_LABEL, filter) ? filter : undefined;
  // az elakadt levelek újraküldése a válasz UTÁN fut: egy lassú e-mail-szolgáltató nem lassíthatja a listát
  after(() => retryFailedNotifications().catch(() => undefined));
  const since = new Date(Date.now() - 30 * 24 * 3600 * 1000);
  const [undelivered, quotes, counts, events] = await Promise.all([
    undeliveredNotificationCount(),
    db.quoteRequest.findMany({ where, orderBy: { createdAt: "desc" }, take: 200, include: { _count: { select: { photos: true } } } }),
    db.quoteRequest.groupBy({ by: ["status"], _count: true }),
    db.siteEvent.groupBy({ by: ["name"], where: { createdAt: { gte: since } }, _count: true }),
  ]);
  const count = (s: QuoteStatus) => counts.find((c) => c.status === s)?._count ?? 0;
  const issues = configIssues();

  return (
    <>
      {issues.length > 0 && (
        <div className="mb-6 rounded-2xl bg-primrose/40 p-5 text-[0.9375rem]">
          <p className="font-semibold">Beállítási teendők</p>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            {issues.map((i) => (
              <li key={i}>{i}</li>
            ))}
          </ul>
        </div>
      )}

      {undelivered > 0 && (
        <div role="alert" className="mb-6 rounded-2xl bg-danger/10 p-5 text-[0.9375rem] text-danger">
          <p className="font-semibold">{undelivered} ajánlatkérésről nem ment ki e-mail-értesítés.</p>
          <p className="mt-1">A kérések itt megvannak, a rendszer pedig újrapróbálkozik. Ha a hiba tartós, ellenőrizze az e-mail-szolgáltató beállításait.</p>
        </div>
      )}

      <nav aria-label="Szűrés állapot szerint" className="flex flex-wrap gap-2">
        <Link href="/admin" className={`rounded-full px-4 py-2 text-[0.9375rem] font-medium ${!activeFilter ? "bg-yew text-white" : "bg-white"}`}>Mind</Link>
        {(Object.keys(STATUS_LABEL) as QuoteStatus[]).map((s) => (
          <Link key={s} href={`/admin?allapot=${s}`} className={`rounded-full px-4 py-2 text-[0.9375rem] font-medium ${activeFilter === s ? "bg-yew text-white" : "bg-white"}`}>
            {STATUS_LABEL[s]} ({count(s)})
          </Link>
        ))}
      </nav>

      {!activeFilter && count("SPAM") > 0 && (
        <p className="mt-4 text-[0.9375rem] text-ink-soft">
          {count("SPAM")} beküldést a rendszer robotgyanúsnak jelölt, ezekről nem ment értesítés.{" "}
          <Link href="/admin?allapot=SPAM" className="link">Nézze át őket</Link> – előfordulhat köztük valódi érdeklődő.
        </p>
      )}

      {quotes.length === 0 ? (
        <p className="mt-8 rounded-2xl bg-white p-8 text-ink-soft">Itt jelennek meg a weboldalról érkező ajánlatkérések. Még nincs egy sem ebben a nézetben.</p>
      ) : (
        <ul className="mt-6 space-y-3">
          {quotes.map((q) => (
            <li key={q.id}>
              <Link href={`/admin/ajanlat/${q.id}`} className="block rounded-2xl bg-white p-5 hover:ring-2 hover:ring-yew">
                <span className="flex flex-wrap items-center justify-between gap-2">
                  <strong className="text-lg">{q.name} <span className="font-normal text-ink-soft">– {q.settlement}</span></strong>
                  <span className={`rounded-full px-3 py-1 text-sm font-semibold ${STATUS_STYLE[q.status]}`}>{STATUS_LABEL[q.status]}</span>
                </span>
                <span className="mt-1 block text-ink-soft">{q.services.map(serviceLabel).join(", ")}</span>
                <span className="mt-2 block text-sm text-ink-soft">{dateTime(q.createdAt)} · {q.reference} · {q._count.photos} fotó</span>
              </Link>
            </li>
          ))}
        </ul>
      )}

      <section className="mt-12" aria-labelledby="meres">
        <h2 id="meres" className="font-display text-2xl">Az elmúlt 30 nap a weboldalon</h2>
        <p className="mt-1 text-[0.9375rem] text-ink-soft">Névtelen számláló: nem tárol sütit és látogatóazonosítót.</p>
        <dl className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {Object.entries(EVENT_LABEL).map(([name, label]) => (
            <div key={name} className="rounded-2xl bg-white p-4">
              <dt className="text-[0.9375rem] text-ink-soft">{label}</dt>
              <dd className="mt-1 font-display text-3xl">{events.find((e) => e.name === name)?._count ?? 0}</dd>
            </div>
          ))}
        </dl>
      </section>
    </>
  );
}
