import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { hasPerm, requireStaff } from "@/server/auth/guards";
import { NotFoundError } from "@/server/errors";
import { canIssueInvoice, getOrderDetail } from "@/server/services/admin/orders";
import { ORDER_STATUS_LABEL, type OrderStatus } from "@/domain/orders/status";
import { RETURN_STATUS_LABEL, RETURN_TYPE_LABEL } from "@/domain/returns/status";
import { Breadcrumbs, PageHeader, Table } from "@/components/ui/misc";
import { Badge, DemoBadge } from "@/components/ui/badge";
import { Input, Select, Textarea } from "@/components/ui/form";
import { Notice } from "@/components/ui/notice";
import { ActionForm, FormField, SubmitButton } from "@/components/admin/kit/action-form";
import { KeyValues, Section } from "@/components/admin/kit/ui";
import { addressLines, EVENT_TYPE_LABEL, OrderStatusBadge, PAYMENT_METHOD_LABEL, PAYMENT_STATUS_LABEL, SHIPMENT_STATUS_LABEL } from "@/components/admin/rendelesek/labels";
import { formatDate, formatHuf } from "@/lib/format";
import { changeStatusAction, internalNoteAction, issueInvoiceAction, retryOutboxAction, shippingQuoteAction, updateShipmentAction } from "../actions";

const OUTBOX_KIND_LABEL: Record<string, string> = { "order.invoice": "Számla kiállítása", "order.payment_email": "Fizetési visszaigazoló e-mail" };
const OUTBOX_STATUS_LABEL: Record<string, string> = { PENDING: "újrapróbálásra vár", RUNNING: "folyamatban", DEAD: "elakadt – kézi újraindítás kell" };

export const metadata: Metadata = { title: "Rendelés" };

export default async function OrderDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireStaff("orders:read");
  const { id } = await params;
  const data = await getOrderDetail(id).catch((e) => {
    if (e instanceof NotFoundError) notFound();
    throw e;
  });
  const { order: o, margin, allowedTransitions, actorNames, method, jobs } = data;
  const stuckJobs = jobs.filter((j) => j.status !== "DONE");
  const canWrite = hasPerm(user, "orders:write");
  const shippingVatless = o.shippingNet;
  const invoiceAllowed = canIssueInvoice(o);

  return (
    <div className="space-y-6">
      <Breadcrumbs items={[{ label: "Rendelések", href: "/admin/rendelesek" }, { label: o.number }]} />
      <PageHeader
        eyebrow={o.customerType === "B2B" ? "Partneri rendelés (B2B)" : "Lakossági rendelés (B2C)"}
        title={o.number}
        description={<span className="flex flex-wrap items-center gap-2"><OrderStatusBadge status={o.status} />{o.isTest && <Badge tone="demo">TESZT rendelés</Badge>}{o.isDemo && <DemoBadge />}<span className="text-sm">Leadva: {formatDate(o.placedAt, true)}</span></span>}
      />

      {o.status === "AWAITING_SHIPPING_QUOTE" && (
        <Notice kind="warning" title="Egyedi fuvardíjra vár">
          Ehhez a küldeményhez nincs rögzített tarifa. Adja meg a nettó fuvardíjat – a rendszer ezután kiszámolja a végösszeget, és fizethetővé teszi a rendelést. Díjat nem becslünk automatikusan.
        </Notice>
      )}

      <div className="grid gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          <Section title="Tételek" description="Egységár a kedvezmények után; fedezet a rendeléskori bekerülési ár pillanatképéből.">
            <Table className="-mx-1">
              <thead>
                <tr><th scope="col">Termék</th><th scope="col" className="text-right">Menny.</th><th scope="col" className="text-right">Listaár</th><th scope="col" className="text-right">Egységár</th><th scope="col" className="text-right">Sor nettó</th><th scope="col" className="text-right">Bekerülés</th><th scope="col" className="text-right">Fedezet</th></tr>
              </thead>
              <tbody>
                {o.items.map((it) => {
                  const m = it.unitCostNet === null ? null : it.lineNet - it.unitCostNet * it.quantity;
                  const disc = it.listPriceNet > 0 ? Math.round(((it.listPriceNet - it.unitPriceNet) / it.listPriceNet) * 1000) / 10 : 0;
                  return (
                    <tr key={it.id}>
                      <td><div className="text-ink">{it.name}</div><div className="text-xs text-muted">{it.sku} · ÁFA {it.vatRate}%</div></td>
                      <td className="text-right tabular whitespace-nowrap">{it.quantity}</td>
                      <td className="text-right tabular whitespace-nowrap">{formatHuf(it.listPriceNet)}</td>
                      <td className="text-right tabular whitespace-nowrap">{formatHuf(it.unitPriceNet)}{disc > 0 && <div className="text-xs text-moss">−{disc}%</div>}</td>
                      <td className="text-right tabular whitespace-nowrap">{formatHuf(it.lineNet)}</td>
                      <td className="text-right tabular whitespace-nowrap text-muted">{it.unitCostNet === null ? "nincs adat" : formatHuf(it.unitCostNet)}</td>
                      <td className="text-right tabular whitespace-nowrap">{m === null ? "–" : <span className={m < 0 ? "text-rust" : ""}>{formatHuf(m)}</span>}</td>
                    </tr>
                  );
                })}
              </tbody>
            </Table>
            <div className="mt-4 grid gap-4 md:grid-cols-2">
              <dl className="space-y-1.5 text-sm tabular">
                <div className="flex justify-between"><dt className="text-muted">Tételek nettó</dt><dd>{formatHuf(o.itemsNet)}</dd></div>
                {o.discountNet > 0 && <div className="flex justify-between"><dt className="text-muted">Kedvezmény{o.couponCode && ` (${o.couponCode})`}</dt><dd className="text-moss">−{formatHuf(o.discountNet)}</dd></div>}
                <div className="flex justify-between"><dt className="text-muted">Szállítás nettó</dt><dd>{shippingVatless === null ? <span className="text-amber">egyedi ajánlatra vár</span> : formatHuf(shippingVatless)}</dd></div>
                <div className="flex justify-between"><dt className="text-muted">ÁFA</dt><dd>{formatHuf(o.vatAmount)}</dd></div>
                <div className="flex justify-between border-t border-line pt-1.5 text-base font-medium"><dt>Fizetendő bruttó</dt><dd>{o.totalGross === null ? "–" : formatHuf(o.totalGross)}</dd></div>
              </dl>
              <div className="rounded-[var(--radius-md)] bg-paper-2 p-3 text-sm">
                <p className="text-xs font-medium tracking-wide text-muted uppercase">Fedezet (tételek)</p>
                <p className="mt-1 text-xl tabular">{formatHuf(margin.margin)}{margin.marginPct !== null && <span className="ml-2 text-sm text-muted">{margin.marginPct}%</span>}</p>
                <p className="mt-1 text-xs text-muted">{margin.complete ? "Minden tételnél ismert a bekerülési ár." : `Csak ${margin.knownLines}/${o.items.length} tételnél ismert a bekerülési ár – a fedezet részleges.`} A bekerülési árak DEMÓ beszállítói ajánlatokból származnak.</p>
              </div>
            </div>
          </Section>

          <div className="grid gap-6 md:grid-cols-2">
            <Section title="Fizetések">
              {o.payments.length === 0 ? <p className="text-sm text-muted">Még nincs fizetési kísérlet. Mód: {PAYMENT_METHOD_LABEL[o.paymentMethod] ?? o.paymentMethod}.</p> : (
                <ul className="space-y-2 text-sm">
                  {o.payments.map((p) => (
                    <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-line/70 pb-2 last:border-0">
                      <span><span className="font-medium">{formatHuf(p.amountGross)}</span> · {p.provider}{p.isTest && <Badge tone="demo" className="ml-1">TESZT</Badge>}<span className="block text-xs text-muted">{formatDate(p.createdAt, true)} · {p.providerRef ?? "–"}</span></span>
                      <Badge tone={p.status === "SUCCEEDED" ? "success" : p.status === "FAILED" ? "danger" : "neutral"}>{PAYMENT_STATUS_LABEL[p.status] ?? p.status}</Badge>
                    </li>
                  ))}
                </ul>
              )}
            </Section>

            <Section title="Számlák" description="Mock számlázó: TESZT- sorszám, valódi számla nem keletkezik.">
              {o.invoices.length === 0 ? <p className="text-sm text-muted">Nincs kiállított számla.</p> : (
                <ul className="space-y-1.5 text-sm">
                  {o.invoices.map((i) => <li key={i.id} className="flex justify-between gap-2"><span className="font-medium">{i.number}</span><span className="text-muted">{i.kind} · {i.provider} · {formatDate(i.createdAt)}{i.isTest && " · TESZT"}</span></li>)}
                </ul>
              )}
              {canWrite && invoiceAllowed && (
                <ActionForm action={issueInvoiceAction} className="mt-3" confirm="Mock (TESZT) számlát állít ki ehhez a rendeléshez?">
                  <input type="hidden" name="orderId" value={o.id} />
                  <SubmitButton size="sm" variant="outline" pendingLabel="Kiállítás…">Mock számla kiállítása</SubmitButton>
                </ActionForm>
              )}
              {stuckJobs.length > 0 && (
                <div className="mt-3 space-y-2" data-testid="outbox-jobs">
                  <Notice kind={stuckJobs.some((j) => j.status === "DEAD") ? "error" : "warning"} title="Függő fizetés utáni feladat">
                    <ul className="space-y-1 text-sm">
                      {stuckJobs.map((j) => (
                        <li key={j.id}>
                          {OUTBOX_KIND_LABEL[j.kind] ?? j.kind}: {OUTBOX_STATUS_LABEL[j.status] ?? j.status} · {j.attempts}. próbálkozás
                          {j.status === "PENDING" && <> · következő: {formatDate(j.runAfter, true)}</>}
                          {j.lastError && <div className="text-xs text-muted">Utolsó hiba: {j.lastError}</div>}
                        </li>
                      ))}
                    </ul>
                  </Notice>
                  {canWrite && (
                    <ActionForm action={retryOutboxAction}>
                      <input type="hidden" name="orderId" value={o.id} />
                      <SubmitButton size="sm" variant="outline" pendingLabel="Újrapróbálás…">Újrapróbálás most</SubmitButton>
                    </ActionForm>
                  )}
                </div>
              )}
            </Section>
          </div>

          <Section title="Szállítás" description={<>Mód: {method?.name ?? o.shippingMethodCode}{o.shippingQuoteNote && <> · Fuvardíj megjegyzés: {o.shippingQuoteNote}</>}</>}>
            {o.shipments.length === 0 ? <p className="text-sm text-muted">Még nincs szállítmány. Szállítás alatt / kézbesítve állapotnál a rendszer TESZT követőszámot generál (személyes átvételnél nem).</p> : (
              <ul className="space-y-4">
                {o.shipments.map((s) => (
                  <li key={s.id} className="rounded-[var(--radius-md)] border border-line p-3">
                    <p className="text-sm"><span className="font-medium">{s.method.name}</span> · {SHIPMENT_STATUS_LABEL[s.status] ?? s.status}{s.deliveredAt && ` · kézbesítve ${formatDate(s.deliveredAt)}`}</p>
                    <p className="text-xs text-muted">Követőszám: {s.trackingCode ?? "–"}{s.trackingCode?.startsWith("TESZT-") && " (mock fuvarozó)"}</p>
                    {canWrite && (
                      <ActionForm action={updateShipmentAction} className="mt-3 flex flex-wrap items-end gap-3">
                        <input type="hidden" name="shipmentId" value={s.id} />
                        <FormField label="Állapot" name="status" htmlFor={`st-${s.id}`} className="min-w-40">
                          <Select id={`st-${s.id}`} name="status" defaultValue={s.status} className="h-9">{Object.entries(SHIPMENT_STATUS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select>
                        </FormField>
                        <FormField label="Követőszám" name="trackingCode" htmlFor={`tc-${s.id}`} className="min-w-48 flex-1">
                          <Input id={`tc-${s.id}`} name="trackingCode" defaultValue={s.trackingCode ?? ""} className="h-9" />
                        </FormField>
                        <SubmitButton size="sm" variant="outline">Mentés</SubmitButton>
                      </ActionForm>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Section>

          <Section title="Eseménynapló">
            <ol className="relative space-y-3 border-l border-line pl-5">
              {[...o.events].reverse().map((e) => (
                <li key={e.id} className="text-sm">
                  <span className="absolute -left-[5px] mt-1.5 size-2.5 rounded-full border border-paper bg-oak" aria-hidden />
                  <p className="text-ink">{e.message}</p>
                  <p className="text-xs text-muted">{formatDate(e.createdAt, true)} · {EVENT_TYPE_LABEL[e.type] ?? e.type}{e.actorId ? ` · ${actorNames[e.actorId] ?? "munkatárs"}` : " · rendszer"}</p>
                </li>
              ))}
            </ol>
          </Section>
        </div>

        <div className="space-y-6">
          {canWrite && allowedTransitions.length > 0 && (
            <Section title="Állapotváltás" description="Csak az állapotgép által engedélyezett átmenetek. Lemondás felszabadítja a foglalást, szállítás kiadja a készletet.">
              <ActionForm action={changeStatusAction} className="space-y-3" confirm="Biztosan módosítja a rendelés állapotát? Az ügyfél (demó) értesítést kap.">
                <input type="hidden" name="orderId" value={o.id} />
                <FormField label="Új állapot" name="to" htmlFor="to" required>
                  <Select id="to" name="to" defaultValue="">
                    <option value="" disabled>Válasszon…</option>
                    {allowedTransitions.map((s) => <option key={s} value={s}>{ORDER_STATUS_LABEL[s as OrderStatus]}</option>)}
                  </Select>
                </FormField>
                <FormField label="Megjegyzés (eseménynaplóba)" name="note" htmlFor="status-note"><Input id="status-note" name="note" maxLength={500} /></FormField>
                <SubmitButton pendingLabel="Módosítás…">Állapot módosítása</SubmitButton>
              </ActionForm>
            </Section>
          )}

          {canWrite && o.status === "AWAITING_SHIPPING_QUOTE" && (
            <Section title="Egyedi fuvardíj" description="Nettó összeg, a rendszer 27% ÁFÁ-val számol.">
              <ActionForm action={shippingQuoteAction} className="space-y-3" confirm="Rögzíti a fuvardíjat? Az ügyfél (demó) ajánlatot kap.">
                <input type="hidden" name="orderId" value={o.id} />
                <FormField label="Fuvardíj (nettó Ft)" name="shippingNet" htmlFor="shippingNet" required><Input id="shippingNet" name="shippingNet" type="number" min={0} step={1} inputMode="numeric" /></FormField>
                <FormField label="Megjegyzés az ügyfélnek" name="note" htmlFor="quote-note" hint="Pl. raklapos fuvar, 2 raklap, várható szállítás."><Input id="quote-note" name="note" maxLength={500} /></FormField>
                <SubmitButton pendingLabel="Rögzítés…">Fuvardíj rögzítése</SubmitButton>
              </ActionForm>
            </Section>
          )}

          <Section title="Ügyfél">
            <KeyValues
              cols={1}
              items={[
                ["Név", o.customerName],
                ["E-mail", o.email],
                ["Telefon", o.phone ?? "–"],
                ["Fiók", o.user ? (o.user.kind === "CUSTOMER" ? <Link className="link" href={`/admin/ugyfelek/${o.user.id}`}>{o.user.name}</Link> : o.user.name) : "Vendég"],
                ...(o.businessAccount ? ([["Partner", <Link key="p" className="link" href={`/admin/partnerek/${o.businessAccount.id}`}>{o.businessAccount.companyName}</Link>]] as Array<[string, ReactNode]>) : []),
                ["Adószám", o.taxNumber ?? "–"],
                ["Fizetési mód", PAYMENT_METHOD_LABEL[o.paymentMethod] ?? o.paymentMethod],
              ]}
            />
            {o.customerNote && <Notice className="mt-3" kind="info" title="Ügyfél megjegyzése">{o.customerNote}</Notice>}
          </Section>

          <Section title="Címek">
            <div className="grid gap-4 text-sm sm:grid-cols-2 xl:grid-cols-1">
              <div><p className="text-xs font-medium tracking-wide text-muted uppercase">Számlázási</p><address className="mt-1 not-italic">{addressLines(o.billingAddress).map((l) => <span key={l} className="block">{l}</span>)}</address></div>
              <div><p className="text-xs font-medium tracking-wide text-muted uppercase">Szállítási</p><address className="mt-1 not-italic">{o.shippingAddress ? addressLines(o.shippingAddress).map((l) => <span key={l} className="block">{l}</span>) : "Megegyezik / átvétel"}</address></div>
            </div>
          </Section>

          {(o.returns.length > 0 || hasPerm(user, "returns:write")) && (
            <Section title="Visszáru / reklamáció">
              {o.returns.length > 0 && <ul className="space-y-1 text-sm">{o.returns.map((r) => <li key={r.id}><Link className="link" href={`/admin/visszaru/${r.id}`}>{r.number}</Link> · {RETURN_TYPE_LABEL[r.type]} · {RETURN_STATUS_LABEL[r.status]}</li>)}</ul>}
              {hasPerm(user, "returns:write") && <Link className="link mt-2 inline-block text-sm" href={`/admin/visszaru?rendeles=${encodeURIComponent(o.number)}#uj`}>Új kérelem rögzítése ehhez a rendeléshez</Link>}
            </Section>
          )}

          <Section title="Belső megjegyzés" description="Csak munkatársak látják.">
            {canWrite ? (
              <ActionForm action={internalNoteAction} className="space-y-3">
                <input type="hidden" name="orderId" value={o.id} />
                <FormField label="Megjegyzés" name="internalNote" htmlFor="internalNote"><Textarea id="internalNote" name="internalNote" defaultValue={o.internalNote ?? ""} maxLength={2000} /></FormField>
                <SubmitButton size="sm" variant="outline">Mentés</SubmitButton>
              </ActionForm>
            ) : (
              <p className="text-sm whitespace-pre-line">{o.internalNote ?? "–"}</p>
            )}
          </Section>
        </div>
      </div>
    </div>
  );
}
