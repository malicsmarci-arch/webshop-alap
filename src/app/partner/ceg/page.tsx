import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Field, Input } from "@/components/ui/form";
import { Notice } from "@/components/ui/notice";
import { PageHeader } from "@/components/ui/misc";
import { ActionForm, SubmitButton } from "@/components/forms/action-form";
import { partnerAccount } from "@/server/services/partner";
import { partnerCan } from "@/domain/auth/permissions";
import { PARTNER_STATUS_LABEL, PARTNER_TYPE_LABEL } from "@/domain/partner/labels";
import { formatDate } from "@/lib/format";
import { updateCompanyAction } from "../actions";
import { partnerPageContext } from "../context";

export const metadata = { title: "Cégadatok" };

export default async function PartnerCompanyPage() {
  const ctx = await partnerPageContext();
  if (!ctx) return null;
  const a = await partnerAccount(ctx);
  const b = (a.billingAddress ?? {}) as { postalCode?: string; city?: string; street?: string };
  const canEdit = partnerCan(ctx.role, "edit_company");
  return (
    <div className="max-w-3xl space-y-6">
      <PageHeader eyebrow="Partneri portál" title="Cégadatok" />
      <Card>
        <CardHeader><CardTitle>Partneri státusz</CardTitle></CardHeader>
        <CardBody>
          <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-[auto_1fr]">
            <dt className="text-muted">Státusz</dt><dd><Badge tone="success">{PARTNER_STATUS_LABEL[a.status]}</Badge>{a.approvedAt ? <span className="ml-2 text-muted">{formatDate(a.approvedAt)}</span> : null}</dd>
            <dt className="text-muted">Tevékenységi kör</dt><dd>{PARTNER_TYPE_LABEL[a.type]}</dd>
            <dt className="text-muted">Adószám</dt><dd className="tabular">{a.taxNumber} <span className="text-xs text-muted">(csak ügyfélszolgálaton keresztül módosítható)</span></dd>
            <dt className="text-muted">Árlista</dt><dd>{a.priceList?.name ?? "–"}</dd>
            <dt className="text-muted">Fizetési feltétel</dt><dd>{a.paymentTermsDays > 0 ? `${a.paymentTermsDays} napos átutalás` : "Előre fizetés"}</dd>
          </dl>
        </CardBody>
      </Card>
      <Card>
        <CardHeader><CardTitle>Számlázási adatok</CardTitle></CardHeader>
        <CardBody>
          {!canEdit && <Notice kind="info" className="mb-4">A cégadatokat csak adminisztrátor szerepkörű ügyintéző módosíthatja.</Notice>}
          <ActionForm action={updateCompanyAction} className="space-y-4">
            <fieldset disabled={!canEdit} className="grid gap-4 sm:grid-cols-2">
              <Field label="Cégnév" htmlFor="companyName" required className="sm:col-span-2"><Input id="companyName" name="companyName" defaultValue={a.companyName} autoComplete="organization" /></Field>
              <Field label="Adószám" htmlFor="taxNumber" hint="Nem módosítható"><Input id="taxNumber" value={a.taxNumber} readOnly disabled /></Field>
              <Field label="Közösségi adószám" htmlFor="euVatNumber"><Input id="euVatNumber" name="euVatNumber" defaultValue={a.euVatNumber ?? ""} /></Field>
              <Field label="Cégjegyzékszám" htmlFor="registrationNumber"><Input id="registrationNumber" name="registrationNumber" defaultValue={a.registrationNumber ?? ""} /></Field>
              <Field label="Weboldal" htmlFor="website"><Input id="website" name="website" defaultValue={a.website ?? ""} inputMode="url" /></Field>
              <Field label="Irányítószám" htmlFor="postalCode" required><Input id="postalCode" name="postalCode" defaultValue={b.postalCode ?? ""} inputMode="numeric" maxLength={4} autoComplete="postal-code" /></Field>
              <Field label="Település" htmlFor="city" required><Input id="city" name="city" defaultValue={b.city ?? ""} autoComplete="address-level2" /></Field>
              <Field label="Utca, házszám" htmlFor="street" required className="sm:col-span-2"><Input id="street" name="street" defaultValue={b.street ?? ""} autoComplete="street-address" /></Field>
            </fieldset>
            {canEdit && <SubmitButton>Mentés</SubmitButton>}
          </ActionForm>
        </CardBody>
      </Card>
    </div>
  );
}
