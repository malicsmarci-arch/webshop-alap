import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { hasPerm, requireStaff } from "@/server/auth/guards";
import { NotFoundError } from "@/server/errors";
import { categoryOptions, getCoupon } from "@/server/services/admin/marketing";
import { couponState } from "@/domain/marketing/coupon";
import { Breadcrumbs, PageHeader, Stat, Table } from "@/components/ui/misc";
import { Badge } from "@/components/ui/badge";
import { ActionForm, SubmitButton } from "@/components/admin/kit/action-form";
import { Section } from "@/components/admin/kit/ui";
import { CouponFields } from "@/components/admin/marketing/coupon-fields";
import { OrderStatusBadge } from "@/components/admin/rendelesek/labels";
import { formatDate, formatHuf } from "@/lib/format";
import { deleteCouponAction, toggleCouponAction, updateCouponAction } from "../../actions";

export const metadata: Metadata = { title: "Kupon" };

export default async function CouponPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireStaff("marketing:read");
  const { id } = await params;
  const c = await getCoupon(id).catch((e) => {
    if (e instanceof NotFoundError) notFound();
    throw e;
  });
  const categories = await categoryOptions();
  const canWrite = hasPerm(user, "marketing:write");
  const st = couponState(c);
  const total = c.redemptions.reduce((s, r) => s + r.amountNet, 0);

  return (
    <div className="space-y-6">
      <Breadcrumbs items={[{ label: "Marketing", href: "/admin/marketing" }, { label: c.code }]} />
      <PageHeader eyebrow="Kupon" title={c.code} description={<span className="flex items-center gap-2"><Badge tone={st.key === "active" ? "success" : "neutral"}>{st.label}</Badge>{c.campaign && <span>{c.campaign}</span>}</span>}
        actions={canWrite && (
          <ActionForm action={toggleCouponAction} hideNotices>
            <input type="hidden" name="id" value={c.id} /><input type="hidden" name="active" value={c.isActive ? "0" : "1"} />
            <SubmitButton variant="outline" size="sm" pendingLabel="…">{c.isActive ? "Kikapcsolás" : "Bekapcsolás"}</SubmitButton>
          </ActionForm>
        )}
      />
      <div className="grid gap-3 sm:grid-cols-3">
        <Stat label="Felhasználás" value={`${c.usedCount}${c.maxUses ? ` / ${c.maxUses}` : ""}`} hint={c.maxUses ? `${Math.max(0, c.maxUses - c.usedCount)} maradt` : "korlátlan keret"} />
        <Stat label="Adott kedvezmény (nettó)" value={formatHuf(total)} hint="az utolsó 50 beváltás alapján" />
        <Stat label="Létrehozva" value={formatDate(c.createdAt)} />
      </div>

      {canWrite && (
        <Section title="Szerkesztés" description={c.usedCount > 0 ? "Felhasznált kupon kódja nem módosítható, és a keret nem csökkenthető a felhasznált darabszám alá." : undefined}>
          <ActionForm action={updateCouponAction} className="space-y-4">
            <input type="hidden" name="id" value={c.id} />
            <CouponFields coupon={c} categories={categories} prefix="edit" />
            <SubmitButton>Mentés</SubmitButton>
          </ActionForm>
        </Section>
      )}

      <Section title="Beváltások">
        {c.redemptions.length === 0 ? <p className="text-sm text-muted">Még nem váltották be.</p> : (
          <Table>
            <thead><tr><th scope="col">Rendelés</th><th scope="col">Típus</th><th scope="col">Állapot</th><th scope="col" className="text-right">Kedvezmény</th><th scope="col">Dátum</th></tr></thead>
            <tbody>{c.redemptions.map((r) => <tr key={r.id}><td><Link className="link" href={`/admin/rendelesek/${r.order.id}`}>{r.order.number}</Link></td><td>{r.order.customerType}</td><td><OrderStatusBadge status={r.order.status} /></td><td className="text-right tabular">{formatHuf(r.amountNet)}</td><td className="text-muted">{formatDate(r.createdAt, true)}</td></tr>)}</tbody>
          </Table>
        )}
      </Section>

      {canWrite && c.usedCount === 0 && c.redemptions.length === 0 && (
        <ActionForm action={deleteCouponAction} confirm={`Véglegesen törli a(z) ${c.code} kupont?`}>
          <input type="hidden" name="id" value={c.id} />
          <SubmitButton variant="danger" size="sm" pendingLabel="Törlés…">Kupon törlése</SubmitButton>
        </ActionForm>
      )}
    </div>
  );
}
