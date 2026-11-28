import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ExternalLink } from "lucide-react";
import { hasPerm, requireStaff } from "@/server/auth/guards";
import { getAdminProduct, productFormOptions } from "@/server/services/admin/products";
import { attributesToRows } from "@/domain/catalog/admin-rules";
import { Breadcrumbs, PageHeader } from "@/components/ui/misc";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge, DemoBadge } from "@/components/ui/badge";
import { Checkbox, Input, Textarea } from "@/components/ui/form";
import { Notice } from "@/components/ui/notice";
import { ActionForm, FormField, SubmitButton } from "@/components/admin/ops/action-form";
import { ProductCoreFields } from "@/components/admin/termekek/product-core-fields";
import { AttributesEditor } from "@/components/admin/termekek/attributes-editor";
import { VariantSection } from "@/components/admin/termekek/variant-section";
import { AccessoriesSection, DocumentsSection, ImagesSection } from "@/components/admin/termekek/evidence-section";
import { PRODUCT_STATUS_LABEL, PRODUCT_STATUS_TONE } from "@/components/admin/termekek/labels";
import { formatDate } from "@/lib/format";
import { saveAttributesAction, updateProductCoreAction, updateProductShippingAction, updateProductSeoAction } from "../actions";

export const metadata: Metadata = { title: "Termék szerkesztése" };

const SECTIONS = [
  ["alapadatok", "Alapadatok"],
  ["kepek", "Képek"],
  ["szallitas", "Szállítás"],
  ["valtozatok", "Változatok és árak"],
  ["jellemzok", "Jellemzők"],
  ["seo", "SEO"],
  ["kapcsolodo", "Kapcsolódó termékek"],
  ["dokumentumok", "Dokumentumok"],
] as const;

function Section({ id, title, description, children }: { id: string; title: string; description?: string; children: React.ReactNode }) {
  return (
    <Card id={id} className="scroll-mt-20">
      <CardHeader><CardTitle>{title}</CardTitle>{description && <p className="mt-1 text-sm text-muted">{description}</p>}</CardHeader>
      <CardBody>{children}</CardBody>
    </Card>
  );
}

export default async function EditProductPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ uj?: string }> }) {
  const user = await requireStaff("products:read");
  const { id } = await params;
  const sp = await searchParams;
  const [product, opts] = await Promise.all([getAdminProduct(id), productFormOptions()]);
  if (!product) notFound();
  const canWrite = hasPerm(user, "products:write");
  const canPrice = hasPerm(user, "pricing:write");
  const ro = !canWrite;

  return (
    <div className="space-y-6">
      <Breadcrumbs items={[{ label: "Termékek", href: "/admin/termekek" }, { label: product.name }]} />
      <PageHeader
        eyebrow={`${product.category.name} · ${product.sku}`}
        title={product.name}
        description={<span className="flex flex-wrap items-center gap-2 text-sm"><Badge tone={PRODUCT_STATUS_TONE[product.status]}>{PRODUCT_STATUS_LABEL[product.status]}</Badge>{product.isDemo && <DemoBadge />}<span>Utoljára módosítva: {formatDate(product.updatedAt, true)}</span></span>}
        actions={product.status === "ACTIVE" ? <Link href={`/termek/${product.slug}`} className="link inline-flex items-center gap-1 text-sm" target="_blank">Megnyitás a webshopban <ExternalLink className="size-3.5" aria-hidden /></Link> : undefined}
      />
      {sp.uj && <Notice kind="success" title="A termék létrejött">Adja meg a változatokat (szín, kiszerelés, ár), a képeket és a dokumentumokat. Amíg nincs aktív állapotban, a webshopban nem jelenik meg.</Notice>}
      {ro && <Notice kind="info">Olvasási jogosultsággal tekinti meg a terméket – módosításhoz termékszerkesztési jog szükséges.</Notice>}

      <nav aria-label="Termékszakaszok" className="no-print sticky top-14 z-20 -mx-4 overflow-x-auto border-b border-line bg-paper/95 px-4 py-2 backdrop-blur md:-mx-8 md:px-8">
        <ul className="flex min-w-max gap-1 text-sm">{SECTIONS.map(([sid, l]) => <li key={sid}><a href={`#${sid}`} className="rounded-full px-3 py-1.5 text-muted hover:bg-ink/5 hover:text-ink">{l}</a></li>)}</ul>
      </nav>

      <div className="grid gap-6">
        <Section id="alapadatok" title="Alapadatok" description="Név, azonosítók, márka, állapot, leírások.">
          <ActionForm action={updateProductCoreAction}>
            <fieldset disabled={ro} className="contents">
              <input type="hidden" name="id" value={product.id} />
              <ProductCoreFields v={product} categories={opts.categories} />
              {canWrite && <div className="mt-5 flex justify-end"><SubmitButton size="md">Alapadatok mentése</SubmitButton></div>}
            </fieldset>
          </ActionForm>
        </Section>

        <Section id="kepek" title="Képek" description="Termékfotók a webshopba. A feltöltött képet WebP-re alakítjuk és 2400 px-re kicsinyítjük.">
          <ImagesSection product={product} canWrite={canWrite} />
        </Section>

        <Section id="szallitas" title="Szállítási adatok" description="A szállítási díj és a csomagolás számításához.">
          <ActionForm action={updateProductShippingAction}>
            <fieldset disabled={ro} className="contents">
              <input type="hidden" name="id" value={product.id} />
              <div className="grid gap-4 sm:grid-cols-2">
                <FormField label="Tömeg / eladási egység (g)" name="weightGrams"><Input id="weightGrams" name="weightGrams" type="number" min={0} defaultValue={product.weightGrams ?? ""} className="h-10" /></FormField>
                <div className="flex items-end pb-2"><Checkbox name="fragile" defaultChecked={product.fragile} label="Törékeny (pl. üveges kiszerelés)" /></div>
              </div>
              {canWrite && <div className="mt-5 flex justify-end"><SubmitButton>Szállítási adatok mentése</SubmitButton></div>}
            </fieldset>
          </ActionForm>
        </Section>

        <Section id="valtozatok" title="Változatok és árak" description={`Szín és kiszerelés szerinti változatok, nettó árak, elérhetőség és mennyiségi kedvezmények.${canPrice ? "" : " Ármódosításhoz árazási jogosultság szükséges."}`}>
          <VariantSection product={product} canWrite={canWrite} canPrice={canPrice} />
        </Section>

        <Section id="jellemzok" title="Jellemzők" description="Összehasonlításhoz és szűréshez megjelenő kulcs–érték adatok.">
          <ActionForm action={saveAttributesAction}>
            <fieldset disabled={ro} className="contents">
              <input type="hidden" name="id" value={product.id} />
              <AttributesEditor initial={attributesToRows(product.attributes)} />
              {canWrite && <div className="mt-4 flex justify-end"><SubmitButton>Jellemzők mentése</SubmitButton></div>}
            </fieldset>
          </ActionForm>
        </Section>

        <Section id="seo" title="SEO" description="Üresen hagyva a terméknévből és a rövid leírásból képezzük.">
          <ActionForm action={updateProductSeoAction}>
            <fieldset disabled={ro} className="contents">
              <input type="hidden" name="id" value={product.id} />
              <div className="grid gap-4">
                <FormField label="SEO cím" name="seoTitle" hint="Ajánlott: legfeljebb 60–70 karakter."><Input id="seoTitle" name="seoTitle" defaultValue={product.seoTitle ?? ""} maxLength={70} /></FormField>
                <FormField label="SEO leírás (meta description)" name="seoDescription" hint="Ajánlott: 120–160 karakter."><Textarea id="seoDescription" name="seoDescription" defaultValue={product.seoDescription ?? ""} maxLength={170} className="min-h-20" /></FormField>
              </div>
              {canWrite && <div className="mt-4 flex justify-end"><SubmitButton>SEO mentése</SubmitButton></div>}
            </fieldset>
          </ActionForm>
        </Section>

        <Section id="kapcsolodo" title="Kapcsolódó termékek" description="A termékoldalon ajánlott termékek (pl. kiegészítő, eszköz, utántöltő).">
          <AccessoriesSection product={product} accessories={opts.accessories} canWrite={canWrite} />
        </Section>

        <Section id="dokumentumok" title="Dokumentumok" description="Biztonsági adatlap, használati útmutató, tanúsítvány.">
          <DocumentsSection product={product} canWrite={canWrite} />
        </Section>

      </div>
    </div>
  );
}
