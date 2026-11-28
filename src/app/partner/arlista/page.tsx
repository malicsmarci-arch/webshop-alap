import Link from "next/link";
import { Search } from "lucide-react";
import { DemoBadge, Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/form";
import { Notice } from "@/components/ui/notice";
import { EmptyState, PageHeader, Table } from "@/components/ui/misc";
import { partnerPriceList, partnerAccount } from "@/server/services/partner";
import { pricingContextFor } from "@/server/services/pricing-context";
import { formatHuf } from "@/lib/format";
import { partnerPageContext } from "../context";

export const metadata = { title: "Partneri árlista" };

const UNIT: Record<string, string> = { PIECE: "db", PACK: "csomag", METER: "fm", BOX: "doboz" };
const RULE: Record<string, string> = { list: "Listaár", pricelist_entry: "Egyedi ár", pricelist_category: "Kategória-kedvezmény", pricelist_default: "Alapkedvezmény", volume: "Mennyiségi" };

export default async function PartnerPriceListPage({ searchParams }: { searchParams: Promise<{ q?: string; kategoria?: string }> }) {
  const ctx = await partnerPageContext();
  if (!ctx) return null;
  const { q = "", kategoria = "" } = await searchParams;
  const [pricing, account] = await Promise.all([pricingContextFor(ctx.user), partnerAccount(ctx)]);
  const all = await partnerPriceList(pricing);
  const categories = [...new Set(all.map((r) => r.categoryName))];
  const needle = q.trim().toLocaleLowerCase("hu-HU");
  const rows = all.filter((r) => (!kategoria || r.categoryName === kategoria) && (!needle || `${r.sku} ${r.productName} ${r.variantName}`.toLocaleLowerCase("hu-HU").includes(needle)));
  const anyDemo = all.some((r) => r.isDemo) || account.priceList?.isDemo;
  return (
    <div className="space-y-6">
      <PageHeader eyebrow={ctx.companyName} title="Partneri árlista" description={<>Érvényes árlista: <strong className="font-medium text-ink">{account.priceList?.name ?? "nincs egyedi árlista – listaárak"}</strong>. Az árak nettó, 1 egységre vonatkoznak; nagyobb mennyiségnél a mennyiségi kedvezmény lehet kedvezőbb (a kettő nem halmozódik).</>} />
      {anyDemo && <Notice kind="demo">Az árlista és a termékárak DEMÓ adatok – nem valós árak.</Notice>}
      <form className="flex flex-col gap-2 sm:flex-row" role="search">
        <label htmlFor="q" className="sr-only">Keresés cikkszámra vagy névre</label>
        <Input id="q" name="q" defaultValue={q} placeholder="Cikkszám vagy terméknév…" className="sm:max-w-sm" />
        <label htmlFor="kategoria" className="sr-only">Kategória</label>
        <Select id="kategoria" name="kategoria" defaultValue={kategoria} className="sm:max-w-xs">
          <option value="">Minden kategória</option>
          {categories.map((c) => <option key={c} value={c}>{c}</option>)}
        </Select>
        <Button type="submit" variant="secondary"><Search className="size-4" aria-hidden />Szűrés</Button>
        {(q || kategoria) && <Link href="/partner/arlista" className="self-center text-sm link">Szűrés törlése</Link>}
      </form>
      {rows.length === 0 ? <EmptyState title="Nincs találat" /> : (
        <Table>
          <thead>
            <tr><th scope="col">Termék</th><th scope="col">Cikkszám</th><th scope="col">Egység</th><th scope="col" className="text-right">Listaár (nettó)</th><th scope="col" className="text-right">Partneri ár (nettó)</th><th scope="col">Szabály</th><th scope="col">Mennyiségi lépcső</th></tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.variantId}>
                <td>
                  <Link href={`/termek/${r.productSlug}`} className="font-medium hover:text-oak-dark">{r.productName}</Link>
                  <span className="flex items-center gap-1.5 text-xs text-muted">{r.colorHex && <span className="size-3 rounded-full border border-black/10" style={{ background: r.colorHex }} aria-hidden />}{r.variantName}{!r.isAvailable && <Badge tone="warning" className="ml-1">nem rendelhető</Badge>}{r.isDemo && <DemoBadge label="Demó" />}</span>
                </td>
                <td className="tabular text-xs">{r.sku}</td>
                <td>{UNIT[r.sellUnit] ?? r.sellUnit}{r.sellUnit === "PACK" ? ` (${r.unitsPerPack} db)` : ""}</td>
                <td className="text-right tabular text-muted">{r.partnerPriceNet < r.listPriceNet ? <s>{formatHuf(r.listPriceNet)}</s> : formatHuf(r.listPriceNet)}</td>
                <td className="text-right font-medium tabular">{formatHuf(r.partnerPriceNet)}{r.discountPct > 0 && <span className="block text-xs font-normal text-moss">−{r.discountPct.toLocaleString("hu-HU")}%</span>}</td>
                <td className="text-xs">{RULE[r.rule] ?? r.rule}</td>
                <td className="text-xs text-muted">{r.volumeTiers.length ? r.volumeTiers.map((t) => `${t.minQty}+: −${t.discountPct}%`).join(", ") : "–"}</td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
      <p className="text-xs text-muted">{rows.length} tétel. Az árak a webshopban és a kosárban is automatikusan érvényesülnek, amíg partnerként van belépve.</p>
    </div>
  );
}
