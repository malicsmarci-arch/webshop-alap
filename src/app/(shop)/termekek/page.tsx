import type { Metadata } from "next";
import { CatalogView, type CatalogSearchParams } from "@/components/shop/catalog-view";
import { DIVISIONS, divisionName } from "@/config/brand";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: { absolute: `Termékek – ${divisionName("shop")}` },
  description: DIVISIONS.shop.description,
  alternates: { canonical: "/termekek" },
};

export default async function ProductsPage({ searchParams }: { searchParams: Promise<CatalogSearchParams> }) {
  return <CatalogView sp={await searchParams} division title="Termékek" description={DIVISIONS.shop.description} />;
}
