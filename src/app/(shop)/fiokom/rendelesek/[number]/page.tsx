import { notFound, redirect } from "next/navigation";
import { Breadcrumbs } from "@/components/ui/misc";
import { getCurrentUser } from "@/server/auth/session";
import { myOrder } from "@/server/services/account";
import { OrderDetail } from "@/components/account/order-detail";

export const metadata = { title: "Rendelés" };

export default async function MyOrderPage({ params }: { params: Promise<{ number: string }> }) {
  const { number } = await params;
  const user = await getCurrentUser();
  if (!user) redirect(`/belepes?next=/fiokom/rendelesek/${encodeURIComponent(number)}`);
  const order = await myOrder(user.id, number);
  if (!order) notFound();
  return (
    <div className="space-y-6">
      <Breadcrumbs items={[{ label: "Rendelések", href: "/fiokom/rendelesek" }, { label: order.number }]} />
      <OrderDetail order={order} />
    </div>
  );
}
