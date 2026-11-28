import type { Metadata } from "next";
import Link from "next/link";
import { Plus } from "lucide-react";
import { requireStaff, hasPerm } from "@/server/auth/guards";
import { listAdminProducts } from "@/server/services/admin/products";
import { PageHeader, Table, EmptyState } from "@/components/ui/misc";
import { Badge, DemoBadge } from "@/components/ui/badge";
import { ButtonLink, Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/form";
import { SubNav, FilterBar } from "@/components/admin/ops/sub-nav";
import { PRODUCT_STATUS_LABEL, PRODUCT_STATUS_TONE, PRODUCT_TABS } from "@/components/admin/termekek/labels";
import { formatHuf, formatDate } from "@/lib/format";

export const metadata: Metadata = { title: "Termékek" };

export default async function AdminProductsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const user = await requireStaff("products:read");
  const sp = await searchParams;
  const products = await listAdminProducts({ q: sp.q, status: sp.status });
  const canWrite = hasPerm(user, "products:write");
  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Katalógus" title="Termékek" description="Termékadatok, változatok, árak és dokumentumok kezelése." actions={canWrite ? <ButtonLink href="/admin/termekek/uj" size="sm"><Plus className="size-4" aria-hidden /> Új termék</ButtonLink> : undefined} />
      <SubNav label="Termék modul" current="/admin/termekek" items={canWrite ? PRODUCT_TABS : PRODUCT_TABS.filter((t) => t.href !== "/admin/termekek/uj")} />
      <FilterBar action="/admin/termekek">
        <div className="min-w-56 flex-1 space-y-1"><label htmlFor="f-q" className="text-xs font-medium text-muted">Keresés</label><Input id="f-q" name="q" defaultValue={sp.q} placeholder="Név vagy cikkszám" className="h-10" /></div>
        <div className="space-y-1"><label htmlFor="f-status" className="text-xs font-medium text-muted">Állapot</label>
          <Select id="f-status" name="status" defaultValue={sp.status ?? ""} className="h-10 min-w-36"><option value="">Mind</option>{Object.entries(PRODUCT_STATUS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></div>
        <Button type="submit" size="sm" variant="secondary">Szűrés</Button>
        {(sp.q || sp.status) && <Link href="/admin/termekek" className="link text-sm">Szűrés törlése</Link>}
      </FilterBar>

      {products.length === 0 ? (
        <EmptyState title="Nincs a szűrésnek megfelelő termék" description="Módosítsa a szűrési feltételeket, vagy vegyen fel új terméket." />
      ) : (
        <Table>
          <thead><tr><th scope="col">Termék</th><th scope="col">Kategória</th><th scope="col">Állapot</th><th scope="col" className="text-right">Változat</th><th scope="col" className="text-right">Nettó ár</th><th scope="col" className="text-right">Elérhető</th><th scope="col">Módosítva</th></tr></thead>
          <tbody>
            {products.map((p) => {
              const prices = p.variants.map((v) => v.priceNet);
              const min = prices.length ? Math.min(...prices) : null;
              const max = prices.length ? Math.max(...prices) : null;
              const avail = p.variants.reduce((s, v) => s + v.inventory.reduce((a, i) => a + i.onHand - i.reserved, 0), 0);
              return (
                <tr key={p.id}>
                  <td>
                    <Link href={`/admin/termekek/${p.id}`} className="font-medium text-ink hover:text-oak-dark">{p.name}</Link>
                    <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-muted"><span className="tabular">{p.sku}</span>{p.isDemo && <DemoBadge label="DEMÓ" />}</div>
                  </td>
                  <td className="text-graphite">{p.category.name}{p.brand && <div className="text-xs text-muted">{p.brand}</div>}</td>
                  <td><Badge tone={PRODUCT_STATUS_TONE[p.status]}>{PRODUCT_STATUS_LABEL[p.status]}</Badge></td>
                  <td className="text-right tabular">{p.variants.length}</td>
                  <td className="text-right tabular whitespace-nowrap">{min === null ? "–" : min === max ? formatHuf(min) : `${formatHuf(min)} – ${formatHuf(max)}`}</td>
                  <td className="text-right tabular">{p.variants.length ? avail : "–"}</td>
                  <td className="text-xs whitespace-nowrap text-muted">{formatDate(p.updatedAt)}</td>
                </tr>
              );
            })}
          </tbody>
        </Table>
      )}
      <p className="text-xs text-muted">Az árak nettó HUF értékek. Minden „DEMÓ” jelölésű termékadat fiktív, nem valós beszállítói ár vagy készlet.</p>
    </div>
  );
}
