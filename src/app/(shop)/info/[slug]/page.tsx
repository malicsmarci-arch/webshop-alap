import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { db } from "@/server/db";
import { ContentArticle } from "@/components/shop/content-page";

export const dynamic = "force-dynamic";
const get = (slug: string) => db.contentPage.findFirst({ where: { slug, isPublished: true, type: "PAGE" } });

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const p = await get((await params).slug);
  return p ? { title: p.seoTitle ?? p.title, description: p.seoDescription ?? p.excerpt ?? undefined, alternates: { canonical: `/info/${p.slug}` } } : {};
}

export default async function InfoPage({ params }: { params: Promise<{ slug: string }> }) {
  const p = await get((await params).slug);
  if (!p) notFound();
  return <ContentArticle page={p} base="/utmutatok" baseLabel="Információk" />;
}
