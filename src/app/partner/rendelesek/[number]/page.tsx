import { notFound } from "next/navigation";
import { Breadcrumbs } from "@/components/ui/misc";
import { OrderDetail } from "@/components/account/order-detail";
import { partnerOrder } from "@/server/services/partner";
import { partnerPageContext } from "../../context";

export const metadata = { title: "Rendelés" };

export default async function PartnerOrderPage({ params }: { params: Promise<{ number: string }> }) {
  const ctx = await partnerPageContext();
  if (!ctx) return null;
  const { number } = await params;
  const order = await partnerOrder(ctx, number);
  if (!order) notFound();
  return (
    <div className="space-y-6">
      <Breadcrumbs items={[{ label: "Rendelések", href: "/partner/rendelesek" }, { label: order.number }]} />
      <OrderDetail order={order} b2b />
    </div>
  );
}
