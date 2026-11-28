import type { Metadata } from "next";
import { CatalogView, type CatalogSearchParams } from "@/components/shop/catalog-view";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Keresés", robots: { index: false, follow: true } };

export default async function SearchPage({ searchParams }: { searchParams: Promise<CatalogSearchParams> }) {
  const sp = await searchParams;
  const q = (Array.isArray(sp.q) ? sp.q[0] : sp.q) ?? "";
  return <CatalogView sp={{ ...sp, q }} eyebrow="Keresés" title={q ? `Találatok: „${q}”` : "Keresés a termékek között"} description="Keressen terméknévre, dekorra (pl. dió, tölgy, fekete) vagy cikkszámra." />;
}
