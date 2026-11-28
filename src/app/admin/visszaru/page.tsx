import type { Metadata } from "next";
import Link from "next/link";
import { hasPerm, requireStaff } from "@/server/auth/guards";
import { listReturns, orderForReturn } from "@/server/services/admin/returns";
import { RETURN_STATUS_LABEL, type ReturnStatus } from "@/domain/returns/status";
import { EmptyState, PageHeader, Table } from "@/components/ui/misc";
import { Input, Select, Textarea } from "@/components/ui/form";
import { Notice } from "@/components/ui/notice";
import { ActionForm, FormField, SubmitButton } from "@/components/admin/kit/action-form";
import { FilterBar, FilterItem, Section, sp, type SearchParams } from "@/components/admin/kit/ui";
import { ReturnStatusBadge, ReturnTypeBadge } from "@/components/admin/visszaru/labels";
import { formatDate } from "@/lib/format";
import { createReturnAction } from "./actions";

export const metadata: Metadata = { title: "Visszáru és reklamáció" };

export default async function ReturnsPage({ searchParams }: { searchParams: SearchParams }) {
  const user = await requireStaff("orders:read");
  const params = await searchParams;
  const f = { type: sp(params, "tipus"), status: sp(params, "allapot"), q: sp(params, "q") };
  const rows = await listReturns(f);
  const canWrite = hasPerm(user, "returns:write");
  const orderNumber = sp(params, "rendeles")?.trim().toUpperCase();
  const order = canWrite && orderNumber ? await orderForReturn(orderNumber) : null;

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Kereskedelem" title="Visszáru és reklamáció" description="Elállások (visszáru) és minőségi reklamációk. A visszaérkezett áru készletre vehető vagy selejtezhető – minden mozgás az RMA-számra hivatkozik." />

      <FilterBar resetHref="/admin/visszaru">
        <FilterItem label="Keresés (RMA, rendelés, e-mail)" htmlFor="q" className="sm:min-w-64"><Input id="q" name="q" defaultValue={f.q} className="h-9" /></FilterItem>
        <FilterItem label="Típus" htmlFor="tipus">
          <Select id="tipus" name="tipus" defaultValue={f.type ?? ""} className="h-9"><option value="">Mind</option><option value="RETURN">Visszáru</option><option value="COMPLAINT">Reklamáció</option></Select>
        </FilterItem>
        <FilterItem label="Állapot" htmlFor="allapot">
          <Select id="allapot" name="allapot" defaultValue={f.status ?? ""} className="h-9"><option value="">Mind</option>{(Object.keys(RETURN_STATUS_LABEL) as ReturnStatus[]).map((s) => <option key={s} value={s}>{RETURN_STATUS_LABEL[s]}</option>)}</Select>
        </FilterItem>
      </FilterBar>

      {rows.length === 0 ? <EmptyState title="Nincs kérelem" description="A szűrőknek megfelelő visszáru vagy reklamáció nem található." /> : (
        <Table>
          <caption className="sr-only">Visszáru- és reklamációs kérelmek</caption>
          <thead><tr><th scope="col">RMA</th><th scope="col">Típus</th><th scope="col">Rendelés</th><th scope="col">Indoklás</th><th scope="col">Állapot</th><th scope="col">Beérkezett</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td className="whitespace-nowrap"><Link className="font-medium text-ink hover:underline" href={`/admin/visszaru/${r.id}`}>{r.number}</Link></td>
                <td><ReturnTypeBadge type={r.type} /></td>
                <td className="whitespace-nowrap"><Link className="link" href={`/admin/rendelesek/${r.order.id}`}>{r.order.number}</Link><div className="text-xs text-muted">{r.order.customerName}</div></td>
                <td className="max-w-xs truncate" title={r.reason}>{r.reason}</td>
                <td><ReturnStatusBadge status={r.status} /></td>
                <td className="whitespace-nowrap text-muted">{formatDate(r.createdAt)}</td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}

      {canWrite && (
        <Section title="Új kérelem rögzítése" description="Pl. telefonos vagy e-mailes bejelentés alapján. Előbb keresse meg a rendelést, majd adja meg a visszaküldött mennyiségeket.">
          <form method="get" className="flex flex-wrap items-end gap-3" aria-label="Rendelés keresése">
            <div className="space-y-1.5"><label htmlFor="rendeles" className="block text-sm font-medium text-graphite">Rendelésszám</label><Input id="rendeles" name="rendeles" defaultValue={orderNumber} placeholder="VRL-2026-00001" className="w-56" /></div>
            <button className="h-11 rounded-full border border-ink/20 px-5 text-sm hover:border-ink" type="submit">Tételek betöltése</button>
          </form>
          {orderNumber && !order && <Notice kind="error" className="mt-3">Nincs {orderNumber} számú rendelés.</Notice>}
          {order && (
            <ActionForm action={createReturnAction} className="mt-5 space-y-4" id="uj">
              <input type="hidden" name="orderNumber" value={order.number} />
              <p className="text-sm text-muted">Rendelés: <strong className="text-ink">{order.number}</strong> · {order.customerName}</p>
              <fieldset className="space-y-2">
                <legend className="text-sm font-medium text-graphite">Érintett tételek és mennyiség</legend>
                {order.items.map((it) => (
                  <div key={it.id} className="flex flex-wrap items-center gap-3 text-sm">
                    <label htmlFor={`qty_${it.id}`} className="min-w-64 flex-1">{it.name} <span className="text-muted">({it.sku}, rendelt: {it.quantity})</span></label>
                    <Input id={`qty_${it.id}`} name={`qty_${it.id}`} type="number" min={0} max={it.quantity} defaultValue={0} className="h-9 w-24" />
                  </div>
                ))}
              </fieldset>
              <div className="grid gap-4 md:grid-cols-3">
                <FormField label="Típus" name="type" htmlFor="type" required>
                  <Select id="type" name="type" defaultValue="COMPLAINT"><option value="COMPLAINT">Reklamáció (minőségi kifogás)</option><option value="RETURN">Visszáru (elállás)</option></Select>
                </FormField>
                <FormField label="Indoklás / bejelentés" name="reason" htmlFor="reason" required className="md:col-span-2"><Textarea id="reason" name="reason" className="min-h-20" maxLength={2000} /></FormField>
              </div>
              <SubmitButton pendingLabel="Rögzítés…">Kérelem rögzítése (RMA-szám)</SubmitButton>
            </ActionForm>
          )}
        </Section>
      )}
    </div>
  );
}
