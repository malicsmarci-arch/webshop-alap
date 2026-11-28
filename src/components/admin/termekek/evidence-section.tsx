import { Trash2 } from "lucide-react";
import { ActionForm, FormField, SubmitButton } from "@/components/admin/ops/action-form";
import { Badge } from "@/components/ui/badge";
import { Checkbox, Input, Select } from "@/components/ui/form";
import { DOCUMENT_KIND_LABEL, type DocumentKind } from "@/domain/catalog/admin-rules";
import { formatDate } from "@/lib/format";
import { ACCESSORY_ROLES, type AdminProduct } from "@/server/services/admin/products";
import { addAccessoryAction, addDocumentAction, addProductImageAction, deleteDocumentAction, deleteProductImageAction, removeAccessoryAction, updateProductImageAction } from "@/app/admin/termekek/actions";

export function DocumentsSection({ product, canWrite }: { product: AdminProduct; canWrite: boolean }) {
  return (
    <div className="space-y-4">
      {product.documents.length === 0 ? <p className="text-sm text-muted">Nincs dokumentum rögzítve.</p> : (
        <ul className="divide-y divide-line rounded-[var(--radius-md)] border border-line bg-white">
          {product.documents.map((d) => (
            <li key={d.id} className="flex flex-wrap items-start justify-between gap-3 px-4 py-3 text-sm">
              <div className="min-w-0 space-y-1">
                <p className="font-medium">{d.title}</p>
                <p className="flex flex-wrap items-center gap-2 text-xs text-muted">
                  <Badge tone={d.kind === "SAFETY_SHEET" ? "info" : "neutral"}>{DOCUMENT_KIND_LABEL[d.kind as DocumentKind]}</Badge>
                  {d.issuer && <span>Kiállító: {d.issuer}</span>}
                  {d.issuedAt && <span>Kelt: {formatDate(d.issuedAt)}</span>}
                  <span>{d.isPublic ? "Nyilvános" : "Csak belső"}</span>
                  {d.url ? <a href={d.url} className="link break-all" target="_blank" rel="noreferrer">{d.url}</a> : <span className="text-amber">Nincs fájl / hivatkozás</span>}
                </p>
              </div>
              {canWrite && (
                <ActionForm action={deleteDocumentAction} confirm="Biztosan törli a dokumentumot?" compact>
                  <input type="hidden" name="documentId" value={d.id} /><input type="hidden" name="productId" value={product.id} />
                  <SubmitButton variant="ghost" pendingText="…"><Trash2 className="size-4" aria-hidden /><span className="sr-only">Dokumentum törlése: {d.title}</span></SubmitButton>
                </ActionForm>
              )}
            </li>
          ))}
        </ul>
      )}
      {canWrite && (
        <ActionForm action={addDocumentAction} resetOnSuccess className="rounded-[var(--radius-md)] border border-dashed border-stone bg-white/40 p-4">
          <input type="hidden" name="productId" value={product.id} />
          <p className="mb-3 text-sm font-medium">Új dokumentum</p>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <FormField label="Cím" name="title" htmlFor="doc-title" required className="lg:col-span-2"><Input id="doc-title" name="title" className="h-10" /></FormField>
            <FormField label="Típus" name="kind" htmlFor="doc-kind"><Select id="doc-kind" name="kind" className="h-10">{Object.entries(DOCUMENT_KIND_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select></FormField>
            <FormField label="Hivatkozás (URL)" name="url" htmlFor="doc-url" hint="Belső útvonal (/…) vagy https:// cím." className="lg:col-span-2"><Input id="doc-url" name="url" className="h-10" /></FormField>
            <FormField label="Kiállító" name="issuer" htmlFor="doc-issuer"><Input id="doc-issuer" name="issuer" className="h-10" placeholder="pl. akkreditált labor" /></FormField>
            <FormField label="Kiállítás dátuma" name="issuedAt" htmlFor="doc-date"><Input id="doc-date" name="issuedAt" type="date" className="h-10" /></FormField>
            <div className="flex items-end pb-2"><Checkbox name="isPublic" defaultChecked label="Nyilvános (termékoldalon letölthető)" /></div>
          </div>
          <div className="mt-3 flex justify-end"><SubmitButton variant="secondary">Dokumentum felvétele</SubmitButton></div>
        </ActionForm>
      )}
    </div>
  );
}

export function AccessoriesSection({ product, accessories, canWrite }: { product: AdminProduct; accessories: Array<{ id: string; name: string; sku: string }>; canWrite: boolean }) {
  return (
    <div className="space-y-4">
      {product.accessoryLinks.length === 0 ? <p className="text-sm text-muted">Nincs kapcsolódó termék hozzárendelve. A termékoldalon a hozzárendelt termékek ajánlóként jelennek meg.</p> : (
        <ul className="divide-y divide-line rounded-[var(--radius-md)] border border-line bg-white">
          {product.accessoryLinks.map((l) => (
            <li key={l.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm">
              <span><Badge tone="oak">{ACCESSORY_ROLES[l.role as keyof typeof ACCESSORY_ROLES] ?? l.role}</Badge> <span className="ml-1">{l.accessory.name}</span> <span className="text-xs text-muted tabular">{l.accessory.sku}</span></span>
              {canWrite && (
                <ActionForm action={removeAccessoryAction} compact>
                  <input type="hidden" name="linkId" value={l.id} /><input type="hidden" name="productId" value={product.id} />
                  <SubmitButton variant="ghost" pendingText="…"><Trash2 className="size-4" aria-hidden /><span className="sr-only">Hozzárendelés törlése: {l.accessory.name}</span></SubmitButton>
                </ActionForm>
              )}
            </li>
          ))}
        </ul>
      )}
      {canWrite && (
        <ActionForm action={addAccessoryAction} resetOnSuccess>
          <input type="hidden" name="productId" value={product.id} />
          <div className="flex flex-wrap items-end gap-3">
            <FormField label="Kapcsolódó termék" name="accessoryId" htmlFor="acc-id" className="min-w-64 flex-1"><Select id="acc-id" name="accessoryId" className="h-10"><option value="">– válasszon –</option>{accessories.filter((a) => a.id !== product.id).map((a) => <option key={a.id} value={a.id}>{a.name} ({a.sku})</option>)}</Select></FormField>
            <FormField label="Szerep" name="role" htmlFor="acc-role"><Select id="acc-role" name="role" className="h-10 w-44">{Object.entries(ACCESSORY_ROLES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select></FormField>
            <SubmitButton variant="secondary">Hozzárendelés</SubmitButton>
          </div>
        </ActionForm>
      )}
    </div>
  );
}

export function ImagesSection({ product, canWrite }: { product: AdminProduct; canWrite: boolean }) {
  const images = product.images.filter((im) => !im.src.startsWith("placeholder:"));
  return (
    <div className="space-y-4">
      {images.length === 0 ? (
        <p className="text-sm text-muted">Nincs feltöltött kép – a webshop addig a változatok színéből generált helyőrzőt mutat („illusztráció” jelöléssel).</p>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {images.map((im) => (
            <li key={im.id} className="space-y-2 rounded-[var(--radius-md)] border border-line bg-white/60 p-3">
              {/* eslint-disable-next-line @next/next/no-img-element -- feltöltött termékfotó előnézete */}
              <img src={im.src} alt={im.alt} className="aspect-square w-full rounded-md object-cover" loading="lazy" />
              {canWrite && (
                <>
                  <ActionForm action={updateProductImageAction} compact>
                    <input type="hidden" name="imageId" value={im.id} /><input type="hidden" name="productId" value={product.id} />
                    <div className="grid grid-cols-[1fr_5rem] gap-2">
                      <FormField label="Képleírás (alt)" name="alt" htmlFor={`im-${im.id}-alt`}><Input id={`im-${im.id}-alt`} name="alt" defaultValue={im.alt} className="h-9" /></FormField>
                      <FormField label="Sorrend" name="sortOrder" htmlFor={`im-${im.id}-sort`}><Input id={`im-${im.id}-sort`} name="sortOrder" type="number" min={0} defaultValue={im.sortOrder} className="h-9" /></FormField>
                    </div>
                    <SubmitButton variant="secondary" size="sm">Mentés</SubmitButton>
                  </ActionForm>
                  <ActionForm action={deleteProductImageAction} compact confirm="Biztosan eltávolítja a képet a termékről?">
                    <input type="hidden" name="imageId" value={im.id} />
                    <SubmitButton variant="ghost" size="sm" pendingText="Törlés…"><Trash2 className="size-4" aria-hidden /> Kép törlése</SubmitButton>
                  </ActionForm>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
      {canWrite && (
        <ActionForm action={addProductImageAction} resetOnSuccess className="rounded-[var(--radius-md)] border border-dashed border-stone bg-white/40 p-4">
          <input type="hidden" name="productId" value={product.id} />
          <div className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
            <FormField label="Képfájl (JPEG, PNG, WebP – max. 10 MB)" name="file" htmlFor="im-new-file"><input id="im-new-file" name="file" type="file" accept="image/jpeg,image/png,image/webp" className="block w-full text-sm" /></FormField>
            <FormField label="Képleírás (alt)" name="alt" htmlFor="im-new-alt" hint="Üresen hagyva a terméknév."><Input id="im-new-alt" name="alt" className="h-10" /></FormField>
            <SubmitButton>Feltöltés</SubmitButton>
          </div>
        </ActionForm>
      )}
    </div>
  );
}
