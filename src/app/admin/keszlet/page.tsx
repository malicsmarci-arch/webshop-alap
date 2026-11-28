import type { Metadata } from "next";
import Link from "next/link";
import { AlertTriangle } from "lucide-react";
import { requireStaff } from "@/server/auth/guards";
import { listStock } from "@/server/services/admin/stock";
import { PageHeader, Stat, Table, EmptyState } from "@/components/ui/misc";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/form";
import { SubNav, FilterBar } from "@/components/admin/ops/sub-nav";
import { INVENTORY_TABS } from "@/components/admin/ops/labels";

export const metadata: Metadata = { title: "Készlet" };

export default async function StockPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requireStaff("inventory:read");
  const sp = await searchParams;
  const [rows, all] = await Promise.all([listStock({ q: sp.q, level: sp.szint }), listStock({})]);
  const lowCount = all.filter((r) => r.low).length;
  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Készlet" title="Készlet és mozgások" description="Változatonkénti készlet, foglalás és újrarendelési pont. Kézi mozgás csak indoklással rögzíthető." />
      <SubNav label="Készlet modul" current="/admin/keszlet" items={INVENTORY_TABS} />
      <div className="grid gap-3 sm:grid-cols-3">
        <Stat label="Változatok" value={all.length} />
        <Stat label="Szabad készlet összesen" value={`${all.reduce((s, r) => s + Math.max(0, r.available), 0)} egység`} />
        <Stat label="Újrarendelési pont alatt" value={lowCount} tone={lowCount ? "warning" : "success"} hint={lowCount ? "Beszerzés javasolt" : "Nincs teendő"} />
      </div>
      <FilterBar action="/admin/keszlet">
        <div className="min-w-56 flex-1 space-y-1"><label htmlFor="f-q" className="text-xs font-medium text-muted">Keresés</label><Input id="f-q" name="q" defaultValue={sp.q} placeholder="Cikkszám, változat vagy termék" className="h-10" /></div>
        <div className="space-y-1"><label htmlFor="f-szint" className="text-xs font-medium text-muted">Készletszint</label>
          <Select id="f-szint" name="szint" defaultValue={sp.szint ?? ""} className="h-10 min-w-48"><option value="">Mind</option><option value="alacsony">Újrarendelési pont alatt</option><option value="nincs">Nincs szabad készlet</option><option value="van">Van szabad készlet</option></Select></div>
        <Button type="submit" size="sm" variant="secondary">Szűrés</Button>
        {(sp.q || sp.szint) && <Link href="/admin/keszlet" className="link text-sm">Szűrés törlése</Link>}
      </FilterBar>
      {rows.length === 0 ? <EmptyState title="Nincs találat" description="Módosítsa a szűrési feltételeket." /> : (
        <Table>
          <thead><tr><th scope="col">Változat</th><th scope="col" className="text-right">Raktáron</th><th scope="col" className="text-right">Foglalt</th><th scope="col" className="text-right">Szabad</th><th scope="col" className="text-right">Újrarend. pont</th><th scope="col">Állapot</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td>
                  <Link href={`/admin/keszlet/${r.id}`} className="font-medium text-ink hover:text-oak-dark">{r.name}</Link>
                  <div className="text-xs text-muted"><span className="tabular">{r.sku}</span> · {r.product.name} · {r.product.category.name}</div>
                </td>
                <td className="text-right tabular">{r.onHand}</td>
                <td className="text-right tabular">{r.reserved || "–"}</td>
                <td className={`text-right tabular font-medium ${r.available <= 0 ? "text-rust" : ""}`}>{r.available}</td>
                <td className="text-right tabular">{r.reorderPoint ?? "–"}</td>
                <td>
                  <span className="flex flex-wrap gap-1 whitespace-nowrap">
                    {r.low && <Badge tone="warning"><AlertTriangle className="size-3" aria-hidden /> Alacsony</Badge>}
                    {!r.isAvailable && <Badge tone="danger">Nem rendelhető</Badge>}
                    {r.available <= 0 && r.leadTimeDays ? <Badge tone="info">Utánrendelés {r.leadTimeDays} nap</Badge> : null}
                    {!r.low && r.isAvailable && r.available > 0 && <Badge tone="success">Rendben</Badge>}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
      <p className="text-xs text-muted">Minden készlet- és árinformáció DEMÓ adat. A készlet csak a készletszolgáltatáson keresztül változik (beérkezés, foglalás, kiadás, kézi korrekció).</p>
    </div>
  );
}
