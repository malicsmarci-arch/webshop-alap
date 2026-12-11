import type { Metadata } from "next";
import { ServiceDetail } from "@/components/service-detail";
import { serviceBySlug } from "@/content/services";
import { pageMeta } from "@/lib/seo";

const service = serviceBySlug("kertepites")!;

export const metadata: Metadata = pageMeta({ title: service.metaTitle, description: service.metaDescription, path: "/kertepites", absoluteTitle: true });

export default function GardenBuildingPage() {
  return <ServiceDetail service={service} />;
}
