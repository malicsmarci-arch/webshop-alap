import Link from "next/link";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState, PageHeader, Table } from "@/components/ui/misc";
import { OrderStatusBadge } from "@/components/account/status-badges";
import { partnerOrders } from "@/server/services/partner";
import { formatDate, formatHuf } from "@/lib/format";
import { partnerPageContext } from "../context";

export const metadata = { title: "Rendelések" };

export default async function PartnerOrdersPage() {
  const ctx = await partnerPageContext();
  if (!ctx) return null;
  const orders = await partnerOrders(ctx);
  return (
    <div className="space-y-6">
      <PageHeader eyebrow={ctx.companyName} title="Rendelések" description="A cég összes ügyintézőjének rendelései." />
      {orders.length === 0 ? (
        <EmptyState title="Még nincs rendelés" action={<ButtonLink href="/partner/gyorsrendeles">Gyorsrendelés</ButtonLink>} />
      ) : (
        <Table>
          <thead><tr><th scope="col">Rendelésszám</th><th scope="col">Dátum</th><th scope="col">Ügyintéző</th><th scope="col">Állapot</th><th scope="col" className="text-right">Tételek</th><th scope="col" className="text-right">Nettó</th><th scope="col" className="text-right">Bruttó</th></tr></thead>
          <tbody>
            {orders.map((o) => (
              <tr key={o.id}>
                <td><Link className="link font-medium tabular" href={`/partner/rendelesek/${o.number}`}>{o.number}</Link></td>
                <td className="tabular">{formatDate(o.placedAt)}</td>
                <td>{o.user?.name ?? o.customerName}</td>
                <td><OrderStatusBadge status={o.status} /></td>
                <td className="text-right tabular">{o._count.items}</td>
                <td className="text-right tabular">{formatHuf(o.itemsNet - o.discountNet + (o.shippingNet ?? 0))}</td>
                <td className="text-right tabular">{o.totalGross === null ? <span className="text-muted">fuvardíjra vár</span> : formatHuf(o.totalGross)}</td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
    </div>
  );
}
