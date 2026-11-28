import { Breadcrumbs } from "@/components/ui/misc";
import { JsonLd } from "@/components/seo/json-ld";
import { renderMarkdown } from "@/lib/markdown";
import { formatDate } from "@/lib/format";
import { APP_URL, BRAND } from "@/config/brand";
import { ButtonLink } from "@/components/ui/button";

export function ContentArticle({ page, base, baseLabel }: { page: { slug: string; title: string; excerpt: string | null; body: string; type: string; updatedAt: Date; publishedAt: Date | null; authorName: string | null }; base: string; baseLabel: string }) {
  const ld = page.type !== "PAGE" ? { "@context": "https://schema.org", "@type": "Article", headline: page.title, description: page.excerpt, dateModified: page.updatedAt.toISOString(), datePublished: page.publishedAt?.toISOString(), publisher: { "@type": "Organization", name: BRAND.name }, mainEntityOfPage: `${APP_URL}${base}/${page.slug}` } : null;
  return (
    <article className="container-page max-w-3xl py-10 md:py-14">
      {ld && <JsonLd data={ld} />}
      <Breadcrumbs items={[{ label: "Kezdőlap", href: "/" }, { label: baseLabel, href: base }, { label: page.title }]} />
      <h1 className="mt-6 text-4xl leading-tight md:text-5xl">{page.title}</h1>
      {page.excerpt && <p className="mt-4 text-lg text-muted">{page.excerpt}</p>}
      <p className="mt-3 text-xs text-muted">Frissítve: {formatDate(page.updatedAt)}{page.authorName ? ` · ${page.authorName}` : ""}</p>
      <div className="prose-vf mt-8" dangerouslySetInnerHTML={{ __html: renderMarkdown(page.body) }} />
      {page.type !== "PAGE" && (
        <div className="mt-12 rounded-[var(--radius-xl)] bg-ink p-8 text-paper">
          <p className="font-display text-2xl">Nézz körül a webshopban</p>
          <p className="mt-2 text-paper/70">Az útmutatóban említett termékek raktárról, gyors szállítással.</p>
          <div className="mt-5 flex flex-wrap gap-3"><ButtonLink href="/termekek" variant="secondary">Termékek</ButtonLink><ButtonLink href="/partnereknek" variant="ghost" className="text-paper hover:bg-white/10">Partnerprogram</ButtonLink></div>
        </div>
      )}
    </article>
  );
}
