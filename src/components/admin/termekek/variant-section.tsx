import { Trash2 } from "lucide-react";
import { ActionForm, FormField, SubmitButton } from "@/components/admin/ops/action-form";
import { Badge, DemoBadge } from "@/components/ui/badge";
import { Checkbox, Input, Select } from "@/components/ui/form";
import { Table } from "@/components/ui/misc";
import { formatHuf } from "@/lib/format";
import { NetGrossPriceInput } from "./net-gross-price";
import type { AdminProduct } from "@/server/services/admin/products";
import { addVolumeTierAction, deleteVariantAction, deleteVolumeTierAction, saveVariantAction } from "@/app/admin/termekek/actions";

type Variant = AdminProduct["variants"][number];

function VariantFields({ v, canPrice, idp }: { v?: Variant; canPrice: boolean; idp: string }) {
  const priceHint = canPrice ? undefined : "Árat csak árazási joggal (pricing:write) lehet módosítani.";
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <FormField label="Cikkszám" name="sku" htmlFor={`${idp}-sku`} required><Input id={`${idp}-sku`} name="sku" defaultValue={v?.sku} className="h-10 uppercase" /></FormField>
      <FormField label="Változat neve" name="name" htmlFor={`${idp}-name`} required className="sm:col-span-1 lg:col-span-2"><Input id={`${idp}-name`} name="name" defaultValue={v?.name} placeholder="pl. #042 Cherry Red – 10 ml" className="h-10" /></FormField>
      <FormField label="Színminta (#RRGGBB)" name="colorHex" htmlFor={`${idp}-color`} hint="A színválasztóban és a helyőrző képen jelenik meg."><Input id={`${idp}-color`} name="colorHex" defaultValue={v?.colorHex ?? ""} placeholder="#B0172B" pattern="#[0-9a-fA-F]{6}" className="h-10" /></FormField>
      <FormField label="Nettó ár (Ft)" name="priceNet" htmlFor={`${idp}-price`} required hint={priceHint}><NetGrossPriceInput id={`${idp}-price`} defaultNet={v?.priceNet} readOnly={!canPrice} /></FormField>
      <FormField label="Áthúzott ár (Ft)" name="compareAtNet" htmlFor={`${idp}-cmp`} hint="Csak valós akciónál."><Input id={`${idp}-cmp`} name="compareAtNet" type="number" min={0} defaultValue={v?.compareAtNet ?? ""} readOnly={!canPrice} className="h-10" /></FormField>
      <FormField label="Átfutási idő (nap)" name="leadTimeDays" htmlFor={`${idp}-lead`} hint="Készlethiány esetén rendelhető."><Input id={`${idp}-lead`} name="leadTimeDays" type="number" min={0} defaultValue={v?.leadTimeDays ?? ""} className="h-10" /></FormField>
      <FormField label="GTIN / EAN" name="gtin" htmlFor={`${idp}-gtin`}><Input id={`${idp}-gtin`} name="gtin" defaultValue={v?.gtin ?? ""} className="h-10" /></FormField>
      <FormField label="Sorrend" name="sortOrder" htmlFor={`${idp}-sort`}><Input id={`${idp}-sort`} name="sortOrder" type="number" min={0} defaultValue={v?.sortOrder ?? 0} className="h-10" /></FormField>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 sm:col-span-2 lg:col-span-4">
        <Checkbox name="isAvailable" defaultChecked={v?.isAvailable ?? true} label="Elérhető (rendelhető)" />
        <Checkbox name="isDemo" defaultChecked={v?.isDemo ?? true} label="DEMÓ adat" />
      </div>
    </div>
  );
}

export function VariantSection({ product, canWrite, canPrice }: { product: AdminProduct; canWrite: boolean; canPrice: boolean }) {
  return (
    <div className="space-y-4">
      {product.variants.length > 0 ? (
        <Table>
          <thead><tr><th scope="col">Változat</th><th scope="col">Szín</th><th scope="col" className="text-right">Nettó ár</th><th scope="col">Elérhetőség</th><th scope="col" className="text-right">Készlet (szabad)</th></tr></thead>
          <tbody>
            {product.variants.map((v) => {
              const free = v.inventory.reduce((s, i) => s + i.onHand - i.reserved, 0);
              return (
                <tr key={v.id}>
                  <td><span className="font-medium">{v.name}</span><div className="text-xs text-muted tabular">{v.sku} {v.isDemo && <DemoBadge label="DEMÓ" />}</div></td>
                  <td className="text-graphite">{v.colorHex ? <span className="inline-flex items-center gap-1.5"><span className="size-4 rounded-full border border-black/10" style={{ background: v.colorHex }} aria-hidden />{v.colorHex}</span> : "–"}</td>
                  <td className="text-right tabular whitespace-nowrap">{formatHuf(v.priceNet)}{v.compareAtNet ? <div className="text-xs text-muted line-through">{formatHuf(v.compareAtNet)}</div> : null}</td>
                  <td>{v.isAvailable ? <Badge tone="success">Elérhető</Badge> : <Badge tone="danger">Nem elérhető</Badge>}{v.leadTimeDays ? <div className="mt-1 text-xs text-muted">átfutás: {v.leadTimeDays} nap</div> : null}</td>
                  <td className="text-right tabular">{free}</td>
                </tr>
              );
            })}
          </tbody>
        </Table>
      ) : (
        <p className="text-sm text-muted">Még nincs változat. Változat (dekor/filc kombináció) nélkül a termék nem rendelhető.</p>
      )}

      {canWrite && product.variants.map((v) => (
        <details key={v.id} className="group rounded-[var(--radius-md)] border border-line bg-white/60">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-sm">
            <span><span className="font-medium">{v.name}</span> <span className="text-muted tabular">· {v.sku}</span></span>
            <span className="text-xs text-oak-dark group-open:hidden">Szerkesztés, mennyiségi kedvezmény</span>
            <span className="hidden text-xs text-muted group-open:inline">Bezárás</span>
          </summary>
          <div className="space-y-5 border-t border-line px-4 py-4">
            <ActionForm action={saveVariantAction}>
              <input type="hidden" name="productId" value={product.id} />
              <input type="hidden" name="variantId" value={v.id} />
              <VariantFields v={v} canPrice={canPrice} idp={`v-${v.id}`} />
              <div className="mt-4 flex justify-end"><SubmitButton>Változat mentése</SubmitButton></div>
            </ActionForm>

            <div>
              <h4 className="mb-2 font-sans text-sm font-semibold">Mennyiségi kedvezmény-lépcsők</h4>
              {v.volumeTiers.length === 0 ? <p className="text-sm text-muted">Nincs lépcső rögzítve.</p> : (
                <ul className="divide-y divide-line rounded-[var(--radius-md)] border border-line bg-white">
                  {v.volumeTiers.map((t) => (
                    <li key={t.id} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
                      <span className="tabular">{t.minQty} db-tól <strong>−{t.discountPct.toLocaleString("hu-HU")} %</strong> · {t.audience === "B2B" ? "csak B2B partnereknek" : "mindenkinek"}</span>
                      {canPrice && (
                        <ActionForm action={deleteVolumeTierAction} confirm="Biztosan törli a lépcsőt?" compact>
                          <input type="hidden" name="tierId" value={t.id} /><input type="hidden" name="productId" value={product.id} />
                          <SubmitButton variant="ghost" pendingText="…"><Trash2 className="size-4" aria-hidden /><span className="sr-only">Lépcső törlése</span></SubmitButton>
                        </ActionForm>
                      )}
                    </li>
                  ))}
                </ul>
              )}
              {canPrice && (
                <ActionForm action={addVolumeTierAction} resetOnSuccess className="mt-3">
                  <input type="hidden" name="variantId" value={v.id} /><input type="hidden" name="productId" value={product.id} />
                  <div className="flex flex-wrap items-end gap-3">
                    <FormField label="Min. mennyiség" name="minQty" htmlFor={`t-${v.id}-q`}><Input id={`t-${v.id}-q`} name="minQty" type="number" min={2} className="h-10 w-32" /></FormField>
                    <FormField label="Kedvezmény (%)" name="discountPct" htmlFor={`t-${v.id}-d`}><Input id={`t-${v.id}-d`} name="discountPct" type="number" step="0.1" min={0.1} max={59.9} className="h-10 w-32" /></FormField>
                    <FormField label="Célcsoport" name="audience" htmlFor={`t-${v.id}-a`}><Select id={`t-${v.id}-a`} name="audience" className="h-10 w-44"><option value="ALL">Mindenki</option><option value="B2B">Csak B2B</option></Select></FormField>
                    <SubmitButton variant="secondary">Lépcső felvétele</SubmitButton>
                  </div>
                </ActionForm>
              )}
            </div>

            <ActionForm action={deleteVariantAction} confirm={`Biztosan törli a(z) ${v.sku} változatot? Ez nem vonható vissza.`} compact>
              <input type="hidden" name="variantId" value={v.id} /><input type="hidden" name="productId" value={product.id} />
              <SubmitButton variant="ghost" pendingText="Törlés…"><Trash2 className="size-4" aria-hidden /> Változat törlése</SubmitButton>
              {v._count.orderItems > 0 && <p className="mt-1 text-xs text-muted">Rendelés hivatkozik rá – törlés helyett jelölje „nem elérhető”-nek.</p>}
            </ActionForm>
          </div>
        </details>
      ))}

      {canWrite && (
        <details className="rounded-[var(--radius-md)] border border-dashed border-stone bg-white/40" open={product.variants.length === 0}>
          <summary className="cursor-pointer list-none px-4 py-3 text-sm font-medium text-oak-dark">+ Új változat felvétele</summary>
          <div className="border-t border-line px-4 py-4">
            {!canPrice && <p className="mb-3 text-sm text-amber">Új változat árral jön létre, ezért árazási jogosultság (pricing:write) szükséges.</p>}
            <ActionForm action={saveVariantAction} resetOnSuccess>
              <input type="hidden" name="productId" value={product.id} />
              <VariantFields canPrice={canPrice} idp="v-new" />
              <div className="mt-4 flex justify-end"><SubmitButton>Változat létrehozása</SubmitButton></div>
            </ActionForm>
          </div>
        </details>
      )}
    </div>
  );
}
