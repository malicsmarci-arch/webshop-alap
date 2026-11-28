import Link from "next/link";
import { ArrowRight, Heart, ShoppingBag } from "lucide-react";
import { redirect } from "next/navigation";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/misc";
import { ButtonLink } from "@/components/ui/button";
import { OrderStatusBadge } from "@/components/account/status-badges";
import { getCurrentUser } from "@/server/auth/session";
import { accountOverview } from "@/server/services/account";
import { formatDate, formatHuf } from "@/lib/format";

export const metadata = { title: "Áttekintés" };

export default async function AccountOverviewPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/belepes?next=/fiokom");
  const o = await accountOverview(user.id);
  const tiles = [
    { href: "/fiokom/rendelesek", label: "Rendelések", value: o.counts.orders, icon: ShoppingBag },
    { href: "/fiokom/kedvencek", label: "Kedvencek", value: o.counts.favorites, icon: Heart },
  ];
  return (
    <div className="space-y-8">
      <h1 className="text-3xl">Áttekintés</h1>
      <ul className="grid grid-cols-2 gap-3">
        {tiles.map(({ href, label, value, icon: Icon }) => (
          <li key={href}>
            <Link href={href} className="group block rounded-[var(--radius-lg)] border border-line bg-white/70 p-4 transition-shadow hover:shadow-[var(--shadow-soft)]">
              <Icon className="size-5 text-oak-dark" aria-hidden />
              <p className="mt-3 text-2xl tabular">{value}</p>
              <p className="flex items-center justify-between text-sm text-muted">{label}<ArrowRight className="size-3.5 opacity-0 transition-opacity group-hover:opacity-100" aria-hidden /></p>
            </Link>
          </li>
        ))}
      </ul>
      <div className="grid gap-6">
        <Card>
          <CardHeader className="flex items-center justify-between"><CardTitle>Legutóbbi rendelések</CardTitle><Link href="/fiokom/rendelesek" className="link text-sm">Összes</Link></CardHeader>
          <CardBody>
            {o.recentOrders.length === 0 ? (
              <EmptyState title="Még nincs rendelése" action={<ButtonLink href="/termekek" size="sm">Termékek</ButtonLink>} />
            ) : (
              <ul className="divide-y divide-line">
                {o.recentOrders.map((r) => (
                  <li key={r.id}>
                    <Link href={`/fiokom/rendelesek/${r.number}`} className="flex items-center justify-between gap-3 py-3 hover:text-oak-dark">
                      <span><span className="font-medium tabular">{r.number}</span><span className="block text-xs text-muted">{formatDate(r.placedAt)}</span></span>
                      <span className="text-right"><OrderStatusBadge status={r.status} /><span className="block text-sm tabular">{r.totalGross === null ? "fuvardíj függvényében" : formatHuf(r.totalGross)}</span></span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
