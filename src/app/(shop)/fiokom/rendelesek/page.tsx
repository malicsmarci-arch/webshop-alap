import Link from "next/link";
import { redirect } from "next/navigation";
import { EmptyState, Table } from "@/components/ui/misc";
import { ButtonLink } from "@/components/ui/button";
import { OrderStatusBadge } from "@/components/account/status-badges";
import { getCurrentUser } from "@/server/auth/session";
import { myOrders } from "@/server/services/account";
import { formatDate, formatHuf } from "@/lib/format";

export const metadata = { title: "Rendelések" };

export default async function MyOrdersPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/belepes?next=/fiokom/rendelesek");
  const orders = await myOrders(user.id);
  return (
    <div className="space-y-6">
      <h1 className="text-3xl">Rendelések</h1>
      {orders.length === 0 ? (
        <EmptyState title="Még nincs rendelése" description="A belépve leadott rendelései itt jelennek meg." action={<ButtonLink href="/termekek">Termékek böngészése</ButtonLink>} />
      ) : (
        <Table>
          <thead><tr><th scope="col">Rendelésszám</th><th scope="col">Dátum</th><th scope="col">Állapot</th><th scope="col" className="text-right">Tételek</th><th scope="col" className="text-right">Bruttó</th></tr></thead>
          <tbody>
            {orders.map((o) => (
              <tr key={o.id}>
                <td><Link className="link font-medium tabular" href={`/fiokom/rendelesek/${o.number}`}>{o.number}</Link></td>
                <td className="tabular">{formatDate(o.placedAt)}</td>
                <td><OrderStatusBadge status={o.status} /></td>
                <td className="text-right tabular">{o._count.items}</td>
                <td className="text-right tabular">{o.totalGross === null ? <span className="text-muted">fuvardíjra vár</span> : formatHuf(o.totalGross)}</td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
    </div>
  );
}
