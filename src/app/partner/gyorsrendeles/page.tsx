import { Notice } from "@/components/ui/notice";
import { ButtonLink } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/misc";
import { QuickOrderForm } from "@/components/partner/quick-order-form";
import { partnerCan } from "@/domain/auth/permissions";
import { orderableSkus } from "@/server/services/partner";
import { partnerPageContext } from "../context";

export const metadata = { title: "Gyorsrendelés" };

export default async function QuickOrderPage() {
  const ctx = await partnerPageContext();
  if (!ctx) return null;
  const allowed = partnerCan(ctx.role, "order");
  const skus = allowed ? await orderableSkus() : [];
  return (
    <div className="max-w-4xl space-y-6">
      <PageHeader eyebrow={ctx.companyName} title="Gyorsrendelés" description="Adja meg a cikkszámokat és a mennyiségeket – a tételek partneri áron kerülnek a kosárba." />
      {allowed ? (
        <QuickOrderForm skus={skus} />
      ) : (
        <Notice kind="warning" title="Megtekintő szerepkör">
          Megtekintő szerepkörrel nem adhat le rendelést. Rendeléshez kérje a cég adminisztrátorát, hogy módosítsa a szerepkörét (Beszerző vagy Adminisztrátor).
          <div className="mt-3"><ButtonLink href="/partner/arlista" size="sm" variant="outline">Árlista megtekintése</ButtonLink></div>
        </Notice>
      )}
    </div>
  );
}
