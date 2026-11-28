import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CatalogView, type CatalogSearchParams } from "@/components/shop/catalog-view";
import { db } from "@/server/db";
import { renderMarkdown } from "@/lib/markdown";

export const dynamic = "force-dynamic";

async function getCategory(slug: string) {
  return db.category.findFirst({ where: { slug, isActive: true } });
}

export async function generateMetadata({ params }: { params: Promise<{ kategoria: string }> }): Promise<Metadata> {
  const c = await getCategory((await params).kategoria);
  if (!c) return {};
  return { title: c.seoTitle ?? c.name, description: c.seoDescription ?? c.description ?? undefined, alternates: { canonical: `/termekek/${c.slug}` } };
}

export default async function CategoryPage({ params, searchParams }: { params: Promise<{ kategoria: string }>; searchParams: Promise<CatalogSearchParams> }) {
  const c = await getCategory((await params).kategoria);
  if (!c) notFound();
  const sp = await searchParams;
  const filtered = Object.keys(sp).length > 0;
  return (
    <CatalogView
      sp={sp}
      categorySlug={c.slug}
      title={c.name}
      description={c.description ?? undefined}
      seoBody={!filtered && c.seoBody ? <div dangerouslySetInnerHTML={{ __html: renderMarkdown(c.seoBody) }} /> : undefined}
    />
  );
}
