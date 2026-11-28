import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { db } from "@/server/db";
import { ContentArticle } from "@/components/shop/content-page";

export const dynamic = "force-dynamic";
const get = (slug: string) => db.contentPage.findFirst({ where: { slug, isPublished: true, type: { in: ["GUIDE", "LANDING"] } } });

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const p = await get((await params).slug);
  if (!p) return {};
  return { title: p.seoTitle ?? p.title, description: p.seoDescription ?? p.excerpt ?? undefined, alternates: { canonical: `/utmutatok/${p.slug}` }, openGraph: { type: "article", title: p.title } };
}

export default async function GuidePage({ params }: { params: Promise<{ slug: string }> }) {
  const p = await get((await params).slug);
  if (!p) notFound();
  return <ContentArticle page={p} base="/utmutatok" baseLabel="Útmutatók" />;
}
