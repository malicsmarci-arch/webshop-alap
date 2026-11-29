import Link from "next/link";
import { notFound } from "next/navigation";
import type { QuoteStatus } from "@prisma/client";
import { dateTime, MAIL_LABEL, STATUS_LABEL } from "@/components/admin/labels";
import { contactPreferenceLabel, frequencyLabel, gardenSizeLabel, serviceLabel } from "@/lib/quote";
import { requireAdmin } from "@/server/admin-auth";
import { db } from "@/server/db";
import { retentionMonths } from "@/server/env";
import { deleteQuoteAction, updateQuoteAction } from "../../../actions";

export default async function QuoteDetail({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ mentve?: string }> }) {
  await requireAdmin(); // az oldalban is, nem csak a layoutban (lásd a lista oldalát)
  const { id } = await params;
  const q = await db.quoteRequest.findUnique({ where: { id }, include: { photos: { orderBy: { createdAt: "asc" } } } });
  if (!q) notFound();
  const saved = (await searchParams).mentve === "1";
  const months = retentionMonths();
  const purgeAt = months ? new Date(new Date(q.createdAt).setMonth(q.createdAt.getMonth() + months)) : null;
  const rows: [string, React.ReactNode][] = [
    ["Telefon", <a key="t" href={`tel:${q.phone}`} className="link">{q.phone}</a>],
    ["E-mail", q.email ? <a key="e" href={`mailto:${q.email}`} className="link">{q.email}</a> : "–"],
    ["Válasz módja", contactPreferenceLabel(q.contactPreference)],
    ["Település", q.settlement],
    ["Munka", q.services.map(serviceLabel).join(", ")],
    ["Gyakoriság", frequencyLabel(q.frequency)],
    ["Kert mérete", gardenSizeLabel(q.gardenSize)],
    ["Beérkezett", dateTime(q.createdAt)],
    ["Értesítő e-mail", MAIL_LABEL[q.notifyStatus]],
    ["Visszaigazolás az ügyfélnek", MAIL_LABEL[q.customerMail]],
  ];
  return (
    <>
      <Link href="/admin" className="link">Vissza a listához</Link>
      <h1 className="mt-4 font-display text-4xl">{q.name}</h1>
      <p className="mt-1 text-ink-soft">Azonosító: {q.reference}</p>
      {saved && <p role="status" className="mt-4 rounded-xl bg-balaton/50 px-4 py-3 font-medium">Mentve.</p>}

      <div className="mt-6 grid gap-6 lg:grid-cols-[1.3fr_0.7fr]">
        <div className="space-y-6">
          <dl className="divide-y divide-line rounded-2xl bg-white px-5">
            {rows.map(([k, v]) => (
              <div key={k} className="grid gap-1 py-3 sm:grid-cols-[12rem_1fr]">
                <dt className="text-ink-soft">{k}</dt>
                <dd className="font-medium">{v}</dd>
              </div>
            ))}
          </dl>
          <div className="rounded-2xl bg-white p-5">
            <h2 className="font-semibold">Leírás</h2>
            <p className="mt-2 whitespace-pre-wrap">{q.message || "Nem írt leírást."}</p>
          </div>
          <div className="rounded-2xl bg-white p-5">
            <h2 className="font-semibold">Fotók ({q.photos.length})</h2>
            {q.photos.length === 0 ? (
              <p className="mt-2 text-ink-soft">Nem csatolt fotót.</p>
            ) : (
              <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
                {q.photos.map((p, i) => (
                  <li key={p.id}>
                    <a href={`/api/admin/foto/${p.id}`} target="_blank" rel="noreferrer">
                      {/* eslint-disable-next-line @next/next/no-img-element -- privát, jogosultsághoz kötött kép */}
                      <img src={`/api/admin/foto/${p.id}?meret=kicsi`} alt={`${i + 1}. fotó megnyitása nagyban`} width={480} height={480} loading="lazy" className="aspect-square w-full rounded-xl object-cover" />
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        <div className="space-y-6">
          <form action={updateQuoteAction} className="rounded-2xl bg-white p-5">
            <input type="hidden" name="id" value={q.id} />
            <label htmlFor="status" className="field-label">Állapot</label>
            <select id="status" name="status" defaultValue={q.status} className="input">
              {(Object.keys(STATUS_LABEL) as QuoteStatus[]).map((s) => (
                <option key={s} value={s}>{STATUS_LABEL[s]}</option>
              ))}
            </select>
            <label htmlFor="adminNote" className="field-label mt-4">Saját jegyzet</label>
            <textarea id="adminNote" name="adminNote" rows={5} defaultValue={q.adminNote ?? ""} className="input" />
            <button type="submit" className="btn btn-dark mt-4 w-full">Mentés</button>
          </form>

          <form action={deleteQuoteAction} className="rounded-2xl bg-white p-5">
            <input type="hidden" name="id" value={q.id} />
            <h2 className="font-semibold">Törlés</h2>
            <p className="mt-1 text-[0.9375rem] text-ink-soft">Az ajánlatkérés és a fotók véglegesen törlődnek (pl. az ügyfél kérésére).</p>
            <p className="mt-2 text-[0.9375rem] text-ink-soft">
              {q.status === "WON" ? "„Megrendelte” állapotban a kérés nem törlődik automatikusan." : purgeAt ? `Automatikus törlés: ${dateTime(purgeAt)}.` : "Automatikus törlés nincs beállítva (QUOTE_RETENTION_MONTHS)."}
            </p>
            <label className="mt-3 flex items-start gap-2.5 text-[0.9375rem]">
              <input type="checkbox" name="confirm" required className="mt-1 size-5 accent-danger" />
              Értem, hogy ez nem vonható vissza.
            </label>
            <button type="submit" className="btn btn-outline mt-4 w-full text-danger">Végleges törlés</button>
          </form>
        </div>
      </div>
    </>
  );
}
