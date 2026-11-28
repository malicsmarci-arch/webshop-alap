import type { shippingConfig } from "@/server/services/admin/settings";
import { Badge, DemoBadge } from "@/components/ui/badge";
import { Checkbox, Input, Select } from "@/components/ui/form";
import { Notice } from "@/components/ui/notice";
import { ActionForm, FormField, SubmitButton } from "@/components/admin/kit/action-form";
import { formatHuf } from "@/lib/format";
import { deleteShippingRateAction, deleteShippingZoneAction, shippingMethodAction, shippingRateAction, shippingZoneAction } from "@/app/admin/beallitasok/actions";

type Cfg = Awaited<ReturnType<typeof shippingConfig>>;
type Rate = Cfg["methods"][number]["zones"][number];

const KIND_LABEL: Record<string, string> = { PICKUP: "Személyes átvétel", OWN_DELIVERY: "Saját kiszállítás", PARCEL: "Házhozszállítás (futár)", PARCEL_LOCKER: "Csomagpont / automata", CUSTOM_QUOTE: "Egyedi ajánlat" };
const kg = (g: number | null) => (g === null ? "∞" : `${(g / 1000).toLocaleString("hu-HU")} kg`);

function RateFields({ rate, methodId, zones, prefix }: { rate?: Rate; methodId: string; zones: Cfg["zones"]; prefix: string }) {
  const id = (n: string) => `${prefix}-${n}`;
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
      <input type="hidden" name="methodId" value={methodId} />
      <FormField label="Zóna" name="zoneId" htmlFor={id("zoneId")}><Select id={id("zoneId")} name="zoneId" defaultValue={rate?.zoneId ?? ""}><option value="">Országos (zóna nélkül)</option>{zones.map((z) => <option key={z.id} value={z.id}>{z.name}</option>)}</Select></FormField>
      <FormField label="Tömeg alsó (g)" name="minWeightGrams" htmlFor={id("min")}><Input id={id("min")} name="minWeightGrams" type="number" min={0} defaultValue={rate?.minWeightGrams ?? 0} /></FormField>
      <FormField label="Tömeg felső (g)" name="maxWeightGrams" htmlFor={id("max")} hint="Üres = nincs"><Input id={id("max")} name="maxWeightGrams" type="number" min={1} defaultValue={rate?.maxWeightGrams ?? ""} /></FormField>
      <FormField label="Nettó díj (Ft)" name="priceNet" htmlFor={id("price")} required><Input id={id("price")} name="priceNet" type="number" min={0} defaultValue={rate?.priceNet ?? ""} /></FormField>
      <FormField label="Ingyenes felett (nettó Ft)" name="freeAboveNet" htmlFor={id("free")}><Input id={id("free")} name="freeAboveNet" type="number" min={1} defaultValue={rate?.freeAboveNet ?? ""} /></FormField>
      <FormField label="Megjegyzés" name="note" htmlFor={id("note")}><Input id={id("note")} name="note" defaultValue={rate?.note ?? ""} maxLength={200} /></FormField>
      <div className="flex flex-wrap gap-x-6 gap-y-2 sm:col-span-2 lg:col-span-6">
        <Checkbox name="isDemo" defaultChecked={rate?.isDemo ?? true} label="DEMÓ tarifa (nem valós ár)" />
        <Checkbox name="confirmReal" label={<>Megerősítem: <strong>valós, jóváhagyott tarifa</strong></>} />
      </div>
    </div>
  );
}

export function ShippingPanel({ cfg }: { cfg: Cfg }) {
  return (
    <div className="space-y-6">
      <Notice kind="warning" title="Hiányzó tarifa = egyedi fuvardíj-ajánlat">
        Ha egy szállítási módhoz az adott zónára és tömegsávra nincs rögzített tarifa, a pénztár nem talál ki díjat: a rendelés „Fuvardíj-ajánlatra vár” állapotba kerül, és a rendeléskezelőben kell egyedi díjat adni. A 2 m feletti panelek csomagküldővel nem küldhetők (hosszlimit).
      </Notice>

      {cfg.methods.map((m) => (
        <section key={m.id} aria-labelledby={`m-${m.id}`} className="rounded-[var(--radius-lg)] border border-line bg-white/70 p-4 md:p-5">
          <div className="flex flex-wrap items-center gap-2">
            <h3 id={`m-${m.id}`} className="text-lg">{m.name}</h3>
            <Badge>{KIND_LABEL[m.kind] ?? m.kind}</Badge>
            {!m.isActive && <Badge tone="neutral">inaktív</Badge>}
            <code className="text-xs text-muted">{m.code}</code>
          </div>
          <details className="mt-3">
            <summary className="cursor-pointer text-sm text-oak-dark">Mód beállításai (korlátok, leírás)</summary>
            <ActionForm action={shippingMethodAction} className="mt-3 space-y-3">
              <input type="hidden" name="id" value={m.id} />
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <FormField label="Név" name="name" htmlFor={`${m.id}-name`} className="lg:col-span-2"><Input id={`${m.id}-name`} name="name" defaultValue={m.name} /></FormField>
                <FormField label="Fuvarozó" name="carrier" htmlFor={`${m.id}-carrier`}><Input id={`${m.id}-carrier`} name="carrier" defaultValue={m.carrier ?? ""} /></FormField>
                <FormField label="Átfutás szöveg" name="leadTimeText" htmlFor={`${m.id}-lt`}><Input id={`${m.id}-lt`} name="leadTimeText" defaultValue={m.leadTimeText ?? ""} /></FormField>
                <FormField label="Max. hossz (mm)" name="maxLengthMm" htmlFor={`${m.id}-len`}><Input id={`${m.id}-len`} name="maxLengthMm" type="number" min={1} defaultValue={m.maxLengthMm ?? ""} /></FormField>
                <FormField label="Max. tömeg (g)" name="maxWeightGrams" htmlFor={`${m.id}-w`}><Input id={`${m.id}-w`} name="maxWeightGrams" type="number" min={1} defaultValue={m.maxWeightGrams ?? ""} /></FormField>
                <FormField label="Max. kerület (mm)" name="maxPackageGirthMm" htmlFor={`${m.id}-g`}><Input id={`${m.id}-g`} name="maxPackageGirthMm" type="number" min={1} defaultValue={m.maxPackageGirthMm ?? ""} /></FormField>
                <FormField label="Sorrend" name="sortOrder" htmlFor={`${m.id}-so`}><Input id={`${m.id}-so`} name="sortOrder" type="number" min={0} defaultValue={m.sortOrder} /></FormField>
                <FormField label="Leírás" name="description" htmlFor={`${m.id}-desc`} className="sm:col-span-2 lg:col-span-4"><Input id={`${m.id}-desc`} name="description" defaultValue={m.description ?? ""} /></FormField>
              </div>
              <div className="flex flex-wrap gap-x-6 gap-y-2"><Checkbox name="allowsFragile" defaultChecked={m.allowsFragile} label="Törékeny termék szállítható" /><Checkbox name="isActive" defaultChecked={m.isActive} label="Aktív" /></div>
              <SubmitButton size="sm" variant="outline">Mentés</SubmitButton>
            </ActionForm>
          </details>

          {m.kind === "CUSTOM_QUOTE" ? (
            <p className="mt-3 text-sm text-muted">Mindig egyedi ajánlat – tarifa nem tartozik hozzá.</p>
          ) : (
            <div className="mt-4 space-y-2">
              <p className="text-sm font-medium text-graphite">Tarifák</p>
              {m.zones.length === 0 && <Notice kind="warning">Nincs rögzített tarifa – ezzel a móddal minden rendelés egyedi fuvardíj-ajánlatra vár.</Notice>}
              <ul className="space-y-2">
                {m.zones.map((r) => (
                  <li key={r.id} className="rounded-[var(--radius-md)] border border-line p-3">
                    <p className="flex flex-wrap items-center gap-2 text-sm">
                      <span className="font-medium">{r.zone?.name ?? "Országos"}</span>
                      <span className="text-muted">{kg(r.minWeightGrams)} – {kg(r.maxWeightGrams)}</span>
                      <span className="tabular font-medium">{formatHuf(r.priceNet)}</span>
                      {r.freeAboveNet !== null && <span className="text-xs text-muted">ingyenes {formatHuf(r.freeAboveNet)} felett</span>}
                      {r.isDemo ? <DemoBadge label="DEMÓ tarifa" /> : <Badge tone="success">Jóváhagyott</Badge>}
                    </p>
                    <details className="mt-2">
                      <summary className="cursor-pointer text-xs text-oak-dark">Szerkesztés</summary>
                      <ActionForm action={shippingRateAction} className="mt-3 space-y-3">
                        <input type="hidden" name="id" value={r.id} />
                        <RateFields rate={r} methodId={m.id} zones={cfg.zones} prefix={r.id} />
                        <SubmitButton size="sm" variant="outline">Mentés</SubmitButton>
                      </ActionForm>
                      <ActionForm action={deleteShippingRateAction} className="mt-2" confirm="Törli a tarifát? Utána ehhez a sávhoz egyedi ajánlat kell.">
                        <input type="hidden" name="id" value={r.id} />
                        <SubmitButton size="sm" variant="ghost" pendingLabel="Törlés…">Tarifa törlése</SubmitButton>
                      </ActionForm>
                    </details>
                  </li>
                ))}
              </ul>
              <details className="rounded-[var(--radius-md)] border border-dashed border-stone p-3">
                <summary className="cursor-pointer text-sm">Új tarifa ehhez a módhoz</summary>
                <ActionForm action={shippingRateAction} className="mt-3 space-y-3" resetOnSuccess>
                  <RateFields methodId={m.id} zones={cfg.zones} prefix={`new-${m.id}`} />
                  <SubmitButton size="sm">Tarifa hozzáadása</SubmitButton>
                </ActionForm>
              </details>
            </div>
          )}
        </section>
      ))}

      <section aria-labelledby="zones-h" className="rounded-[var(--radius-lg)] border border-line bg-white/70 p-4 md:p-5">
        <h3 id="zones-h" className="text-lg">Szállítási zónák</h3>
        <p className="mt-1 text-sm text-muted">Irányítószám-előtagok; a leghosszabb egyező előtag dönt.</p>
        <ul className="mt-3 space-y-3">
          {cfg.zones.map((z) => (
            <li key={z.id} className="rounded-[var(--radius-md)] border border-line p-3">
              <ActionForm action={shippingZoneAction} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 lg:items-end">
                <input type="hidden" name="id" value={z.id} />
                <FormField label="Kód" name="code" htmlFor={`${z.id}-code`}><Input id={`${z.id}-code`} name="code" defaultValue={z.code} /></FormField>
                <FormField label="Név" name="name" htmlFor={`${z.id}-name`}><Input id={`${z.id}-name`} name="name" defaultValue={z.name} /></FormField>
                <FormField label="Irányítószám-előtagok" name="postalPrefixes" htmlFor={`${z.id}-pp`} hint={`${z._count.rates} tarifa használja`}><Input id={`${z.id}-pp`} name="postalPrefixes" defaultValue={z.postalPrefixes.join(", ")} /></FormField>
                <div><SubmitButton size="sm" variant="outline">Mentés</SubmitButton></div>
              </ActionForm>
              {z._count.rates === 0 && (
                <ActionForm action={deleteShippingZoneAction} className="mt-2" confirm={`Törli a(z) ${z.name} zónát?`}>
                  <input type="hidden" name="id" value={z.id} />
                  <SubmitButton size="sm" variant="ghost" pendingLabel="Törlés…">Zóna törlése</SubmitButton>
                </ActionForm>
              )}
            </li>
          ))}
        </ul>
        <details className="mt-3 rounded-[var(--radius-md)] border border-dashed border-stone p-3">
          <summary className="cursor-pointer text-sm">Új zóna</summary>
          <ActionForm action={shippingZoneAction} className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4 lg:items-end" resetOnSuccess>
            <FormField label="Kód" name="code" htmlFor="nz-code"><Input id="nz-code" name="code" /></FormField>
            <FormField label="Név" name="name" htmlFor="nz-name"><Input id="nz-name" name="name" /></FormField>
            <FormField label="Irányítószám-előtagok" name="postalPrefixes" htmlFor="nz-pp" hint="pl. 83, 87, 8360"><Input id="nz-pp" name="postalPrefixes" /></FormField>
            <div><SubmitButton size="sm">Zóna létrehozása</SubmitButton></div>
          </ActionForm>
        </details>
      </section>
    </div>
  );
}
