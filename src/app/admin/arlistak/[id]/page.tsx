import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireStaff } from "@/server/auth/guards";
import { NotFoundError } from "@/server/errors";
import { getPriceList, previewPrices, priceListEditorOptions, RULE_LABEL } from "@/server/services/admin/pricelists";
import { Breadcrumbs, PageHeader, Table } from "@/components/ui/misc";
import { Badge, DemoBadge } from "@/components/ui/badge";
import { Checkbox, Input, Textarea } from "@/components/ui/form";
import { Notice } from "@/components/ui/notice";
import { ActionForm, FormField, SubmitButton } from "@/components/admin/kit/action-form";
import { Section, sp, type SearchParams } from "@/components/admin/kit/ui";
import { PartnerStatusBadge } from "@/components/admin/partnerek/labels";
import { formatHuf } from "@/lib/format";
import { categoryDiscountsAction, deleteEntryAction, deletePriceListAction, updatePriceListAction, upsertEntryAction } from "../actions";

export const metadata: Metadata = { title: "Árlista" };

export default async function PriceListPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: SearchParams }) {
  await requireStaff("pricing:write");
  const { id } = await params;
  const qs = await searchParams;
  const qty = Math.max(1, Math.min(500, Number(sp(qs, "menny")) || 1));
  const pl = await getPriceList(id).catch((e) => {
    if (e instanceof NotFoundError) notFound();
    throw e;
  });
  const [{ categories, variants }, preview] = await Promise.all([priceListEditorOptions(), previewPrices(id, qty)]);
  const catDisc = (pl.categoryDiscounts as Record<string, number> | null) ?? {};

  return (
    <div className="space-y-6">
      <Breadcrumbs items={[{ label: "Partneri árlisták", href: "/admin/arlistak" }, { label: pl.name }]} />
      <PageHeader eyebrow="Partneri árlista" title={pl.name} description={<span className="flex flex-wrap items-center gap-2">{pl.isDemo && <DemoBadge label="DEMÓ árlista" />}<span>Alap kedvezmény: {pl.defaultDiscountPct}% · {pl.entries.length} tételes ár · {pl.accounts.length} partner</span></span>} />

      <div className="grid gap-6 xl:grid-cols-3">
        <Section title="Alapadatok" className="xl:col-span-2">
          <ActionForm action={updatePriceListAction} className="grid gap-4 md:grid-cols-2">
            <input type="hidden" name="id" value={pl.id} />
            <FormField label="Név" name="name" htmlFor="name" required><Input id="name" name="name" defaultValue={pl.name} maxLength={120} /></FormField>
            <FormField label="Alap kedvezmény (%)" name="defaultDiscountPct" htmlFor="defaultDiscountPct" required hint="Minden termékre, ha nincs tételes ár vagy kategória-kedvezmény."><Input id="defaultDiscountPct" name="defaultDiscountPct" type="number" min={0} max={60} step={0.5} defaultValue={pl.defaultDiscountPct} /></FormField>
            <FormField label="Leírás" name="description" htmlFor="description" className="md:col-span-2"><Textarea id="description" name="description" defaultValue={pl.description ?? ""} className="min-h-16" maxLength={500} /></FormField>
            <Checkbox name="isDemo" defaultChecked={pl.isDemo} label="DEMÓ árlista" />
            <div className="md:col-span-2"><SubmitButton size="sm">Mentés</SubmitButton></div>
          </ActionForm>
        </Section>

        <Section title="Hozzárendelt partnerek">
          {pl.accounts.length === 0 ? <p className="text-sm text-muted">Nincs. Hozzárendelés a partner adatlapján.</p> : <ul className="space-y-2 text-sm">{pl.accounts.map((a) => <li key={a.id} className="flex items-center justify-between gap-2"><Link className="link" href={`/admin/partnerek/${a.id}`}>{a.companyName}</Link><PartnerStatusBadge status={a.status} /></li>)}</ul>}
          {pl.accounts.length === 0 && (
            <ActionForm action={deletePriceListAction} className="mt-4" confirm="Véglegesen törli az árlistát és a tételes árait?">
              <input type="hidden" name="id" value={pl.id} />
              <SubmitButton size="sm" variant="danger" pendingLabel="Törlés…">Árlista törlése</SubmitButton>
            </ActionForm>
          )}
        </Section>
      </div>

      <Section title="Kategória-kedvezmények (%)" description="Felülírja az alap kedvezményt az adott kategóriában. Üres mező = nincs külön kedvezmény.">
        <ActionForm action={categoryDiscountsAction} className="space-y-4">
          <input type="hidden" name="id" value={pl.id} />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {categories.map((c) => (
              <FormField key={c.id} label={c.name} name={`cat_${c.id}`} htmlFor={`cat_${c.id}`} hint={c.isActive ? undefined : "inaktív kategória"}>
                <Input id={`cat_${c.id}`} name={`cat_${c.id}`} type="number" min={0} max={60} step={0.5} defaultValue={catDisc[c.id] ?? ""} />
              </FormField>
            ))}
          </div>
          <SubmitButton size="sm">Kategória-kedvezmények mentése</SubmitButton>
        </ActionForm>
      </Section>

      <Section title="Tételes (változatonkénti) fix árak" description="Nettó egységár; nem lehet magasabb a listaárnál. Ha van tételes ár, a kategória- és alap kedvezmény nem érvényes rá.">
        {pl.entries.length > 0 && (
          <Table className="mb-4">
            <thead><tr><th scope="col">Cikkszám</th><th scope="col">Termék</th><th scope="col" className="text-right">Listaár</th><th scope="col" className="text-right">Partneri ár</th><th scope="col" className="text-right">Kedvezmény</th><th scope="col"><span className="sr-only">Művelet</span></th></tr></thead>
            <tbody>
              {pl.entries.map((e) => (
                <tr key={e.id}>
                  <td className="whitespace-nowrap">{e.variant.sku}</td>
                  <td>{e.variant.product.name} – {e.variant.name}</td>
                  <td className="text-right tabular whitespace-nowrap">{formatHuf(e.variant.priceNet)}</td>
                  <td className="text-right tabular whitespace-nowrap font-medium">{formatHuf(e.priceNet)}</td>
                  <td className="text-right tabular">{e.variant.priceNet > 0 ? `${Math.round(((e.variant.priceNet - e.priceNet) / e.variant.priceNet) * 1000) / 10}%` : "–"}</td>
                  <td className="text-right">
                    <ActionForm action={deleteEntryAction} confirm={`Törli a(z) ${e.variant.sku} tételes árát?`} hideNotices>
                      <input type="hidden" name="entryId" value={e.id} />
                      <SubmitButton size="sm" variant="ghost" pendingLabel="…">Törlés</SubmitButton>
                    </ActionForm>
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
        <ActionForm action={upsertEntryAction} className="flex flex-wrap items-end gap-3" resetOnSuccess>
          <input type="hidden" name="id" value={pl.id} />
          <FormField label="Cikkszám (változat)" name="sku" htmlFor="sku" className="min-w-64 flex-1">
            <Input id="sku" name="sku" list="sku-list" autoComplete="off" placeholder="VRL-SLIM-2780-…" />
          </FormField>
          <datalist id="sku-list">{variants.map((v) => <option key={v.sku} value={v.sku}>{`${v.product.name} – ${v.name} (${formatHuf(v.priceNet)})`}</option>)}</datalist>
          <FormField label="Partneri nettó ár (Ft)" name="priceNet" htmlFor="priceNet" className="w-48"><Input id="priceNet" name="priceNet" type="number" min={1} step={1} /></FormField>
          <SubmitButton pendingLabel="Mentés…">Tételes ár mentése</SubmitButton>
        </ActionForm>
      </Section>

      <Section
        title="Hatályos árak előnézete"
        description="A webshop árazási motorjával (resolveUnitPrice) számolva, B2B kontextusban, aktív termékekre. Mennyiségi lépcső is számít, ha kedvezőbb."
        actions={
          <form method="get" className="flex items-end gap-2" aria-label="Előnézet mennyisége">
            <div className="space-y-1"><label htmlFor="menny" className="block text-xs font-medium text-muted">Mennyiség</label><Input id="menny" name="menny" type="number" min={1} max={500} defaultValue={qty} className="h-9 w-24" /></div>
            <button type="submit" className="h-9 rounded-full border border-ink/20 px-4 text-sm hover:border-ink">Frissítés</button>
          </form>
        }
      >
        <Notice kind="demo" className="mb-3">A listaárak DEMÓ termékadatok – nem valós beszállítói vagy eladási árak.</Notice>
        <Table>
          <thead><tr><th scope="col">Termék</th><th scope="col">Kategória</th><th scope="col" className="text-right">Listaár</th><th scope="col" className="text-right">Partneri egységár</th><th scope="col" className="text-right">Kedv.</th><th scope="col">Szabály</th></tr></thead>
          <tbody>
            {preview.map((r) => (
              <tr key={r.variantId}>
                <td><div>{r.name}</div><div className="text-xs text-muted">{r.sku}</div></td>
                <td className="text-muted">{r.category}</td>
                <td className="text-right tabular whitespace-nowrap">{formatHuf(r.listPriceNet)}</td>
                <td className="text-right tabular whitespace-nowrap font-medium">{formatHuf(r.unitPriceNet)}</td>
                <td className="text-right tabular">{r.discountPct > 0 ? `${r.discountPct}%` : "–"}</td>
                <td><Badge tone={r.rule === "list" ? "neutral" : r.rule === "pricelist_entry" ? "dark" : "oak"}>{RULE_LABEL[r.rule]}</Badge></td>
              </tr>
            ))}
          </tbody>
        </Table>
      </Section>
    </div>
  );
}
