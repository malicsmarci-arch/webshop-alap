import { Breadcrumbs } from "./breadcrumbs";

/** Az aloldalak egységes fejrésze: morzsamenü, főcím, bevezető. */
export function PageHeader({ crumbs, title, lead, children }: { crumbs: { name: string; path: string }[]; title: string; lead?: string; children?: React.ReactNode }) {
  return (
    <header className="wrap pb-8 pt-6 md:pb-10 md:pt-9">
      <Breadcrumbs items={crumbs} />
      <h1 className="display-2 mt-4 max-w-[26ch]">{title}</h1>
      {lead && <p className="lead mt-3 max-w-[60ch] text-ink-soft">{lead}</p>}
      {children}
    </header>
  );
}
