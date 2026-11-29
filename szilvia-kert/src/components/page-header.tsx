import { Breadcrumbs } from "./breadcrumbs";

/** Az aloldalak egységes fejrésze: morzsamenü, főcím, bevezető. */
export function PageHeader({ crumbs, title, lead, children }: { crumbs: { name: string; path: string }[]; title: string; lead?: string; children?: React.ReactNode }) {
  return (
    <header className="wrap pb-10 pt-8 md:pb-14 md:pt-12">
      <Breadcrumbs items={crumbs} />
      <h1 className="display-2 mt-6 max-w-[20ch]">{title}</h1>
      {lead && <p className="lead mt-5 max-w-[56ch] text-ink-soft">{lead}</p>}
      {children}
    </header>
  );
}
