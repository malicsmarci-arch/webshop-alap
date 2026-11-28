import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { DemoBadge, Badge } from "@/components/ui/badge";
import { Notice } from "@/components/ui/notice";
import { OrderStatusBadge } from "@/components/account/status-badges";
import { formatDate, formatHuf } from "@/lib/format";

interface Addr { name?: string; company?: string; postalCode?: string; city?: string; street?: string }

interface OrderLike {
  number: string;
  status: string;
  customerType: string;
  placedAt: Date;
  customerName: string;
  email: string;
  phone: string | null;
  billingAddress: unknown;
  shippingAddress: unknown;
  taxNumber: string | null;
  shippingMethodCode: string;
  shippingNet: number | null;
  itemsNet: number;
  discountNet: number;
  vatAmount: number;
  totalGross: number | null;
  couponCode: string | null;
  paymentMethod: string;
  customerNote: string | null;
  isDemo: boolean;
  isTest: boolean;
  items: Array<{ id: string; sku: string; name: string; quantity: number; unitPriceNet: number; listPriceNet: number; vatRate: number; lineNet: number }>;
  shipments: Array<{ id: string; status: string; trackingCode: string | null; scheduledAt: Date | null; deliveredAt: Date | null; method: { name: string } }>;
  invoices: Array<{ number: string; kind: string; isTest: boolean; createdAt: Date }>;
  user?: { name: string; email: string } | null;
}

const PAYMENT: Record<string, string> = { mock_card: "Bankkártya (TESZT)", bank_transfer: "Átutalás", cash_on_pickup: "Fizetés átvételkor" };
const SHIP_STATUS: Record<string, string> = { PENDING: "Előkészítés", PACKED: "Csomagolva", HANDED_OVER: "Futárnak átadva", IN_TRANSIT: "Úton", DELIVERED: "Kézbesítve", FAILED: "Sikertelen" };

function Address({ a }: { a: Addr | null }) {
  if (!a) return <p className="text-sm text-muted">–</p>;
  return (
    <address className="text-sm not-italic leading-relaxed">
      {a.name}{a.company ? <><br />{a.company}</> : null}<br />{a.postalCode} {a.city}<br />{a.street}
    </address>
  );
}

export function OrderDetail({ order, b2b = false }: { order: OrderLike; b2b?: boolean }) {
  const itemsAfterDiscount = order.itemsNet - order.discountNet;
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-3xl tabular">{order.number}</h1>
        <OrderStatusBadge status={order.status} />
        {(order.isDemo || order.isTest) && <DemoBadge label={order.isTest ? "TESZT rendelés" : "DEMÓ"} />}
        {order.customerType === "B2B" && <Badge tone="oak">Partneri</Badge>}
      </div>
      <p className="text-sm text-muted">Leadva: {formatDate(order.placedAt, true)}{order.user ? ` · ${order.user.name}` : ""}</p>
      {order.status === "AWAITING_SHIPPING_QUOTE" && <Notice kind="warning">A szállítási díjat munkatársunk egyedileg határozza meg – e-mailben értesítjük, és utána fizethető a rendelés.</Notice>}

      <div className="relative overflow-x-auto rounded-[var(--radius-lg)] border border-line bg-white/80">
        <table className="w-full min-w-[560px] text-sm">
          <caption className="sr-only">Rendelt tételek</caption>
          <thead className="border-b border-line bg-paper-2/60 text-left text-xs tracking-wide text-muted uppercase">
            <tr><th scope="col" className="px-4 py-2.5 font-medium">Termék</th><th scope="col" className="px-4 py-2.5 text-right font-medium">Mennyiség</th><th scope="col" className="px-4 py-2.5 text-right font-medium">Nettó egységár</th><th scope="col" className="px-4 py-2.5 text-right font-medium">Nettó</th></tr>
          </thead>
          <tbody>
            {order.items.map((i) => (
              <tr key={i.id} className="border-b border-line/70 last:border-0">
                <td className="px-4 py-3">{i.name}<span className="block text-xs text-muted tabular">{i.sku}</span></td>
                <td className="px-4 py-3 text-right tabular">{i.quantity}</td>
                <td className="px-4 py-3 text-right tabular">{formatHuf(i.unitPriceNet)}{i.listPriceNet > i.unitPriceNet && <span className="block text-xs text-muted line-through">{formatHuf(i.listPriceNet)}</span>}</td>
                <td className="px-4 py-3 text-right tabular">{formatHuf(i.lineNet)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <dl className="grid grid-cols-[1fr_auto] gap-x-6 gap-y-1 border-t border-line bg-paper/60 px-4 py-3 text-sm">
          <dt className="text-right text-muted">Termékek (nettó)</dt><dd className="text-right tabular">{formatHuf(order.itemsNet)}</dd>
          {order.discountNet > 0 && <><dt className="text-right text-muted">Kedvezmény{order.couponCode ? ` (${order.couponCode})` : ""}</dt><dd className="text-right tabular">−{formatHuf(order.discountNet)}</dd></>}
          <dt className="text-right text-muted">Szállítás (nettó)</dt><dd className="text-right tabular">{order.shippingNet === null ? "egyedi ajánlat" : formatHuf(order.shippingNet)}</dd>
          <dt className="text-right text-muted">ÁFA</dt><dd className="text-right tabular">{formatHuf(order.vatAmount)}</dd>
          <dt className="text-right font-medium">{b2b ? "Fizetendő (bruttó)" : "Összesen (bruttó)"}</dt><dd className="text-right text-lg font-medium tabular">{order.totalGross === null ? `${formatHuf(itemsAfterDiscount + order.vatAmount)} + szállítás` : formatHuf(order.totalGross)}</dd>
        </dl>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <Card><CardHeader><CardTitle className="text-base">Számlázási adatok</CardTitle></CardHeader><CardBody><Address a={order.billingAddress as Addr} />{order.taxNumber && <p className="mt-2 text-sm">Adószám: <span className="tabular">{order.taxNumber}</span></p>}</CardBody></Card>
        <Card><CardHeader><CardTitle className="text-base">Szállítás</CardTitle></CardHeader><CardBody><Address a={order.shippingAddress as Addr | null} /><p className="mt-2 text-sm text-muted">{order.shipments[0]?.method.name ?? order.shippingMethodCode}</p></CardBody></Card>
        <Card><CardHeader><CardTitle className="text-base">Fizetés és kapcsolat</CardTitle></CardHeader><CardBody className="space-y-1 text-sm"><p>{PAYMENT[order.paymentMethod] ?? order.paymentMethod}</p><p className="text-muted">{order.email}</p>{order.phone && <p className="text-muted">{order.phone}</p>}</CardBody></Card>
      </div>

      {(order.shipments.length > 0 || order.invoices.length > 0) && (
        <div className="grid gap-4 md:grid-cols-2">
          {order.shipments.length > 0 && (
            <Card><CardHeader><CardTitle className="text-base">Küldemények</CardTitle></CardHeader><CardBody>
              <ul className="space-y-2 text-sm">
                {order.shipments.map((s) => <li key={s.id} className="flex justify-between gap-3"><span>{s.method.name}{s.trackingCode && <span className="block text-xs text-muted tabular">Követés: {s.trackingCode}</span>}</span><span className="text-muted">{SHIP_STATUS[s.status] ?? s.status}{s.deliveredAt ? ` · ${formatDate(s.deliveredAt)}` : ""}</span></li>)}
              </ul>
            </CardBody></Card>
          )}
          {order.invoices.length > 0 && (
            <Card><CardHeader><CardTitle className="text-base">Számlák</CardTitle></CardHeader><CardBody>
              <ul className="space-y-2 text-sm">
                {order.invoices.map((i) => <li key={i.number} className="flex justify-between gap-3"><span className="tabular">{i.number}</span><span className="text-muted">{formatDate(i.createdAt)}{i.isTest ? " · TESZT" : ""}</span></li>)}
              </ul>
            </CardBody></Card>
          )}
        </div>
      )}
      {order.customerNote && <Card><CardBody className="pt-5 text-sm"><p className="font-medium">Megjegyzés</p><p className="mt-1 whitespace-pre-line text-muted">{order.customerNote}</p></CardBody></Card>}
    </div>
  );
}
