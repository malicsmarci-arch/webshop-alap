import type { Metadata } from "next";
import Link from "next/link";
import { requireStaff } from "@/server/auth/guards";
import { listCustomers } from "@/server/services/admin/customers";
import { pageOf } from "@/server/services/admin/util";
import { EmptyState, PageHeader, Table } from "@/components/ui/misc";
import { Badge, DemoBadge } from "@/components/ui/badge";
import { Input } from "@/components/ui/form";
import { FilterBar, FilterItem, Pagination, sp, type SearchParams } from "@/components/admin/kit/ui";
import { formatDate, formatHuf } from "@/lib/format";

export const metadata: Metadata = { title: "Ügyfelek" };

export default async function CustomersPage({ searchParams }: { searchParams: SearchParams }) {
  await requireStaff("customers:read");
  const params = await searchParams;
  const q = sp(params, "q");
  const data = await listCustomers({ q, page: pageOf(sp(params, "oldal")) });

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Kereskedelem" title="Ügyfelek" description="Regisztrált lakossági ügyfelek – csak olvasható, adattakarékos nézet. Partneri ügyintézők a B2B partnereknél, vendég rendelések a rendeléseknél találhatók." />
      <FilterBar resetHref="/admin/ugyfelek">
        <FilterItem label="Keresés (név, e-mail)" htmlFor="q" className="sm:min-w-72"><Input id="q" name="q" defaultValue={q} className="h-9" /></FilterItem>
      </FilterBar>
      {data.rows.length === 0 ? <EmptyState title="Nincs találat" /> : (
        <>
          <Table>
            <caption className="sr-only">Ügyfelek</caption>
            <thead><tr><th scope="col">Ügyfél</th><th scope="col" className="text-right">Rendelés</th><th scope="col" className="text-right">Érték (bruttó)</th><th scope="col">Regisztrált</th></tr></thead>
            <tbody>
              {data.rows.map((u) => (
                <tr key={u.id}>
                  <td>
                    <Link href={`/admin/ugyfelek/${u.id}`} className="font-medium text-ink hover:underline">{u.name}</Link>
                    <div className="flex flex-wrap items-center gap-1 text-xs text-muted">{u.email}{u.isDemo && <DemoBadge label="DEMÓ" />}{!u.isActive && <Badge tone="neutral">inaktív</Badge>}</div>
                  </td>
                  <td className="text-right tabular">{u._count.orders}</td>
                  <td className="text-right tabular whitespace-nowrap">{formatHuf(u.totalGross)}</td>
                  <td className="whitespace-nowrap text-muted">{formatDate(u.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </Table>
          <Pagination page={data.page} pages={data.pages} total={data.total} basePath="/admin/ugyfelek" params={{ q }} />
        </>
      )}
    </div>
  );
}
