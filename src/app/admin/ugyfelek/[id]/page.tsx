import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { hasPerm, requireStaff } from "@/server/auth/guards";
import { NotFoundError } from "@/server/errors";
import { getCustomer } from "@/server/services/admin/customers";
import { RETURN_STATUS_LABEL, RETURN_TYPE_LABEL } from "@/domain/returns/status";
import { Breadcrumbs, PageHeader, Table } from "@/components/ui/misc";
import { Badge, DemoBadge } from "@/components/ui/badge";
import { KeyValues, Section } from "@/components/admin/kit/ui";
import { OrderStatusBadge } from "@/components/admin/rendelesek/labels";
import { formatDate, formatHuf } from "@/lib/format";

export const metadata: Metadata = { title: "Ügyfél" };


export default async function CustomerPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireStaff("customers:read");
  const { id } = await params;
  const c = await getCustomer(id).catch((e) => {
    if (e instanceof NotFoundError) notFound();
    throw e;
  });
  const canOrders = hasPerm(user, "orders:read");

  return (
    <div className="space-y-6">
      <Breadcrumbs items={[{ label: "Ügyfelek", href: "/admin/ugyfelek" }, { label: c.name }]} />
      <PageHeader eyebrow="Lakossági ügyfél" title={c.name} description={<span className="flex flex-wrap gap-2">{c.isDemo && <DemoBadge />}{!c.isActive && <Badge>inaktív fiók</Badge>}<Badge tone={c.marketingOptIn ? "success" : "neutral"}>{c.marketingOptIn ? "Hírlevél: feliratkozott" : "Hírlevél: nem kér"}</Badge></span>} />

      <Section title="Elérhetőség" description="Csak a kapcsolattartáshoz szükséges adatok. Címek a rendeléseknél láthatók.">
        <KeyValues cols={3} items={[["E-mail", c.email], ["Telefon", c.phone ?? "–"], ["Regisztráció", formatDate(c.createdAt)], ["Utolsó belépés", formatDate(c.lastLoginAt, true)]]} />
      </Section>

      <Section title={`Rendelések (${c.orders.length})`}>
        {c.orders.length === 0 ? <p className="text-sm text-muted">Nincs rendelés.</p> : (
          <Table>
            <thead><tr><th scope="col">Szám</th><th scope="col">Állapot</th><th scope="col" className="text-right">Bruttó</th><th scope="col">Dátum</th></tr></thead>
            <tbody>
              {c.orders.map((o) => (
                <tr key={o.id}>
                  <td>{canOrders ? <Link className="link" href={`/admin/rendelesek/${o.id}`}>{o.number}</Link> : o.number}{o.isTest && <Badge tone="demo" className="ml-2">TESZT</Badge>}</td>
                  <td><OrderStatusBadge status={o.status} /></td>
                  <td className="text-right tabular whitespace-nowrap">{formatHuf(o.totalGross)}</td>
                  <td className="text-muted">{formatDate(o.placedAt)}</td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Section>

      {c.returnRequests.length > 0 && (
        <Section title="Visszáru / reklamáció">
          <ul className="space-y-1 text-sm">{c.returnRequests.map((r) => <li key={r.id}><Link className="link" href={`/admin/visszaru/${r.id}`}>{r.number}</Link> · {RETURN_TYPE_LABEL[r.type]} · {RETURN_STATUS_LABEL[r.status]}</li>)}</ul>
        </Section>
      )}
    </div>
  );
}
