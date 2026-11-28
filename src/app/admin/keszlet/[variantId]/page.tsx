import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { hasPerm, requireStaff } from "@/server/auth/guards";
import { getVariantStock, MANUAL_MOVEMENT_LABEL } from "@/server/services/admin/stock";
import { isLowStock } from "@/domain/reporting/metrics";
import { Breadcrumbs, PageHeader, Stat, Table } from "@/components/ui/misc";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge, DemoBadge } from "@/components/ui/badge";
import { Input, Select } from "@/components/ui/form";
import { Notice } from "@/components/ui/notice";
import { ActionForm, FormField, SubmitButton } from "@/components/admin/ops/action-form";
import { MOVEMENT_LABEL } from "@/components/admin/ops/labels";
import { formatDate, formatHuf } from "@/lib/format";
import { adjustStockAction, setReorderPointAction } from "../actions";

export const metadata: Metadata = { title: "Változat készlete" };

export default async function VariantStockPage({ params }: { params: Promise<{ variantId: string }> }) {
  const user = await requireStaff("inventory:read");
  const { variantId } = await params;
  const data = await getVariantStock(variantId);
  if (!data) notFound();
  const { variant: v, movements, actorName, onHand, reserved, available } = data;
  const canWrite = hasPerm(user, "inventory:write");
  const reorderPoint = v.inventory.find((i) => i.location.isDefault)?.reorderPoint ?? null;
  const low = isLowStock({ onHand, reserved, reorderPoint });
  return (
    <div className="space-y-6">
      <Breadcrumbs items={[{ label: "Készlet", href: "/admin/keszlet" }, { label: v.sku }]} />
      <PageHeader eyebrow={v.product.name} title={v.name} description={<span className="flex flex-wrap items-center gap-2 text-sm"><span className="tabular">{v.sku}</span>{v.isDemo && <DemoBadge />}{low && <Badge tone="warning">Újrarendelési pont alatt</Badge>}{hasPerm(user, "products:read") && <Link href={`/admin/termekek/${v.product.id}`} className="link">Termékadatlap</Link>}</span>} />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Raktáron" value={onHand} />
        <Stat label="Foglalt" value={reserved} hint="rendelésekhez lefoglalva" />
        <Stat label="Szabad" value={available} tone={available <= 0 ? "warning" : "success"} />
        <Stat label="Újrarendelési pont" value={reorderPoint ?? "–"} tone={low ? "warning" : "default"} />
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_1fr]">
        {canWrite && (
          <Card>
            <CardHeader><CardTitle>Kézi készletmozgás</CardTitle><p className="mt-1 text-sm text-muted">Az indoklás kötelező és az auditnaplóba kerül. A készlet nem csökkenhet a foglalt mennyiség ({reserved}) alá.</p></CardHeader>
            <CardBody>
              <ActionForm action={adjustStockAction} resetOnSuccess>
                <input type="hidden" name="variantId" value={v.id} />
                <div className="grid gap-3 sm:grid-cols-2">
                  <FormField label="Mozgás típusa" name="type" required><Select id="type" name="type" className="h-10">{Object.entries(MANUAL_MOVEMENT_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select></FormField>
                  <FormField label="Mennyiség" name="qty" required hint="Korrekciónál előjeles (pl. −2); selejtnél/visszárunál pozitív."><Input id="qty" name="qty" type="number" className="h-10" /></FormField>
                  <FormField label="Indoklás" name="reason" required className="sm:col-span-2"><Input id="reason" name="reason" maxLength={300} placeholder="pl. leltáreltérés 2026. novemberi leltár alapján" className="h-10" /></FormField>
                  <FormField label="Egységár (nettó, opcionális)" name="unitCostNet" hint="Visszárunál a bekerülési érték rögzítéséhez."><Input id="unitCostNet" name="unitCostNet" type="number" min={0} className="h-10" /></FormField>
                </div>
                <div className="mt-4 flex justify-end"><SubmitButton>Mozgás rögzítése</SubmitButton></div>
              </ActionForm>
              <ActionForm action={setReorderPointAction} className="mt-6 border-t border-line pt-4">
                <input type="hidden" name="variantId" value={v.id} />
                <div className="flex flex-wrap items-end gap-3">
                  <FormField label="Újrarendelési pont" name="reorderPoint" hint="Üresen hagyva nincs figyelmeztetés."><Input id="reorderPoint" name="reorderPoint" type="number" min={0} defaultValue={reorderPoint ?? ""} className="h-10 w-40" /></FormField>
                  <SubmitButton variant="secondary">Mentés</SubmitButton>
                </div>
              </ActionForm>
            </CardBody>
          </Card>
        )}
      </div>

      <section className="space-y-3">
        <h2 className="text-2xl">Mozgásnapló</h2>
        {movements.length === 0 ? <Notice>Még nincs készletmozgás.</Notice> : (
          <Table>
            <thead><tr><th scope="col">Időpont</th><th scope="col">Típus</th><th scope="col" className="text-right">Mennyiség</th><th scope="col" className="text-right">Egységár</th><th scope="col">Hivatkozás</th><th scope="col">Megjegyzés</th><th scope="col">Rögzítette</th></tr></thead>
            <tbody>
              {movements.map((m) => (
                <tr key={m.id}>
                  <td className="whitespace-nowrap text-xs">{formatDate(m.createdAt, true)}</td>
                  <td><Badge tone={m.type === "SCRAP" ? "danger" : m.type === "RECEIPT" || m.type === "RETURN" ? "success" : m.type === "RESERVATION" || m.type === "RELEASE" ? "info" : "neutral"}>{MOVEMENT_LABEL[m.type]}</Badge></td>
                  <td className={`text-right tabular font-medium ${m.quantity < 0 ? "text-rust" : "text-moss"}`}>{m.quantity > 0 ? "+" : ""}{m.quantity}{m.type === "RESERVATION" || m.type === "RELEASE" ? <span className="block text-[0.65rem] font-normal text-muted">foglalás</span> : null}</td>
                  <td className="text-right tabular text-xs">{m.unitCostNet ? formatHuf(m.unitCostNet) : "–"}</td>
                  <td className="text-xs tabular">{m.reference ?? "–"}</td>
                  <td className="max-w-64 text-xs text-graphite">{m.note ?? "–"}</td>
                  <td className="text-xs text-muted">{m.createdById ? (actorName[m.createdById] ?? "–") : "rendszer"}</td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </section>
    </div>
  );
}
