import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/server/db";
import { PageHeader } from "@/components/ui/misc";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Útmutatók – tudástár", description: "Gyakorlati útmutatók a termékek használatához, tárolásához és ápolásához.", alternates: { canonical: "/utmutatok" } };

export default async function GuidesPage() {
  const pages = await db.contentPage.findMany({ where: { isPublished: true, type: { in: ["GUIDE", "LANDING"] } }, orderBy: [{ type: "asc" }, { publishedAt: "desc" }] });
  return (
    <div className="container-page py-10 md:py-14">
      <PageHeader eyebrow="Tudástár" title="Útmutatók" description="Gyakorlati tudás a termékek használatához – reklámszöveg és kitalált állítások nélkül." />
      <div className="mt-10 grid gap-6 md:grid-cols-2">
        {pages.map((g) => (
          <Link key={g.id} href={`/utmutatok/${g.slug}`} className="group rounded-[var(--radius-xl)] border border-line bg-white/70 p-7 transition-shadow hover:shadow-[var(--shadow-soft)]">
            <p className="eyebrow">{g.type === "LANDING" ? "Szolgáltatás" : "Útmutató"}</p>
            <h2 className="mt-2 text-2xl group-hover:text-oak-dark">{g.title}</h2>
            {g.excerpt && <p className="mt-2 text-muted">{g.excerpt}</p>}
          </Link>
        ))}
      </div>
    </div>
  );
}
