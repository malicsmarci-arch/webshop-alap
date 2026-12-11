import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ServiceDetail } from "@/components/service-detail";
import { SERVICES, serviceBySlug, serviceHref } from "@/content/services";
import { pageMeta } from "@/lib/seo";

// A kertépítés saját címen él (/kertepites), ezért itt nem szerepel.
const HERE = SERVICES.filter((s) => s.group === "fenntartas");

export const dynamicParams = false;
export const generateStaticParams = () => HERE.map((s) => ({ slug: s.slug }));

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const s = serviceBySlug((await params).slug);
  if (!s) return {};
  return pageMeta({ title: s.metaTitle, description: s.metaDescription, path: serviceHref(s.slug), absoluteTitle: true });
}

export default async function ServicePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const s = HERE.find((x) => x.slug === slug);
  if (!s) notFound();
  return <ServiceDetail service={s} />;
}
