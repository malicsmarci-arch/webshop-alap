import type { Metadata } from "next";
import Link from "next/link";
import { hasPerm, requireStaff } from "@/server/auth/guards";
import { categoryOptions, listCoupons } from "@/server/services/admin/marketing";
import { COUPON_TYPE_LABEL, couponState } from "@/domain/marketing/coupon";
import { EmptyState, PageHeader, Table } from "@/components/ui/misc";
import { Badge } from "@/components/ui/badge";
import { ActionForm, SubmitButton } from "@/components/admin/kit/action-form";
import { Section } from "@/components/admin/kit/ui";
import { CouponFields, MarketingNav } from "@/components/admin/marketing/coupon-fields";
import { formatDate, formatHuf } from "@/lib/format";
import { createCouponAction } from "./actions";

export const metadata: Metadata = { title: "Marketing – kuponok" };

const STATE_TONE = { active: "success", scheduled: "info", expired: "neutral", exhausted: "warning", inactive: "neutral" } as const;

export default async function MarketingPage() {
  const user = await requireStaff("marketing:read");
  const [coupons, categories] = await Promise.all([listCoupons(), categoryOptions()]);
  const canWrite = hasPerm(user, "marketing:write");
  const catName = (id: string) => categories.find((c) => c.id === id)?.name ?? "?";

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Marketing" title="Kuponok, SEO, konverzió" description="Kampánykuponok kezelése. A kupon a kosár szintjén, a jogosult tételekre arányosan érvényesül; partneri árral alapértelmezésben nem vonható össze." />
      <MarketingNav current="kuponok" />

      {coupons.length === 0 ? <EmptyState title="Nincs kupon" /> : (
        <Table>
          <caption className="sr-only">Kuponok</caption>
          <thead><tr><th scope="col">Kód</th><th scope="col">Kedvezmény</th><th scope="col">Feltételek</th><th scope="col">Érvényesség</th><th scope="col" className="text-right">Felhasználás</th><th scope="col" className="text-right">Adott kedvezmény</th><th scope="col">Állapot</th></tr></thead>
          <tbody>
            {coupons.map((c) => {
              const st = couponState(c);
              return (
                <tr key={c.id}>
                  <td className="whitespace-nowrap"><Link href={`/admin/marketing/kuponok/${c.id}`} className="font-mono font-medium text-ink hover:underline">{c.code}</Link>{c.campaign && <div className="text-xs text-muted">{c.campaign}</div>}</td>
                  <td className="whitespace-nowrap">{c.type === "PERCENT" ? `${c.value}%` : c.type === "FIXED" ? formatHuf(c.value) : "Ingyenes szállítás"}<div className="text-xs text-muted">{COUPON_TYPE_LABEL[c.type]}</div></td>
                  <td className="text-xs text-muted">
                    {c.minOrderNet ? <div>min. {formatHuf(c.minOrderNet)} nettó</div> : null}
                    {c.categoryIds.length > 0 && <div>{c.categoryIds.map(catName).join(", ")}</div>}
                    {c.b2cOnly && <div>csak lakossági</div>}
                    {c.perUserLimit && <div>{c.perUserLimit}/vásárló</div>}
                  </td>
                  <td className="text-xs whitespace-nowrap text-muted">{c.validFrom ? formatDate(c.validFrom) : "azonnal"} – {c.validUntil ? formatDate(c.validUntil) : "visszavonásig"}</td>
                  <td className="text-right tabular">{c.usedCount}{c.maxUses ? ` / ${c.maxUses}` : ""}</td>
                  <td className="text-right tabular whitespace-nowrap">{formatHuf(c.discountTotalNet)}<div className="text-xs text-muted">{c.redemptions} rendelés</div></td>
                  <td><Badge tone={STATE_TONE[st.key]}>{st.label}</Badge></td>
                </tr>
              );
            })}
          </tbody>
        </Table>
      )}

      {canWrite && (
        <Section title="Új kupon" description="Valós kedvezményt csak jóváhagyott kampányhoz rögzítsen. Felhasznált kupon nem törölhető, csak kikapcsolható.">
          <ActionForm action={createCouponAction} className="space-y-4" resetOnSuccess>
            <CouponFields categories={categories} prefix="new" />
            <SubmitButton pendingLabel="Létrehozás…">Kupon létrehozása</SubmitButton>
          </ActionForm>
        </Section>
      )}
    </div>
  );
}
