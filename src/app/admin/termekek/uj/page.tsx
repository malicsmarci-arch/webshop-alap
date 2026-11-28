import type { Metadata } from "next";
import { requireStaff } from "@/server/auth/guards";
import { productFormOptions } from "@/server/services/admin/products";
import { PageHeader, Breadcrumbs } from "@/components/ui/misc";
import { Card, CardBody } from "@/components/ui/card";
import { Notice } from "@/components/ui/notice";
import { ActionForm, SubmitButton } from "@/components/admin/ops/action-form";
import { SubNav } from "@/components/admin/ops/sub-nav";
import { ProductCoreFields } from "@/components/admin/termekek/product-core-fields";
import { PRODUCT_TABS } from "@/components/admin/termekek/labels";
import { createProductAction } from "../actions";

export const metadata: Metadata = { title: "Új termék" };

export default async function NewProductPage() {
  await requireStaff("products:write");
  const { categories } = await productFormOptions();
  return (
    <div className="max-w-4xl space-y-6">
      <Breadcrumbs items={[{ label: "Termékek", href: "/admin/termekek" }, { label: "Új termék" }]} />
      <PageHeader eyebrow="Katalógus" title="Új termék" description="Az alapadatok mentése után a termék piszkozatként jön létre; a változatokat, árakat, képeket és dokumentumokat a következő lépésben adhatja meg." />
      <SubNav label="Termék modul" current="/admin/termekek/uj" items={PRODUCT_TABS} />
      <Notice kind="demo" title="Valós adatot csak igazolt forrásból">Ne rögzítsen kitalált árat vagy termékállítást. Fejlesztői környezetben a „DEMÓ termékadat” jelölés alapértelmezetten be van kapcsolva.</Notice>
      <Card>
        <CardBody className="pt-5">
          <ActionForm action={createProductAction}>
            <ProductCoreFields v={{ status: "DRAFT", isDemo: true }} categories={categories} />
            <div className="mt-6 flex justify-end"><SubmitButton size="md">Termék létrehozása</SubmitButton></div>
          </ActionForm>
        </CardBody>
      </Card>
    </div>
  );
}
