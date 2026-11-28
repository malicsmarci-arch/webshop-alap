import { redirect } from "next/navigation";
import { Download, ShieldAlert } from "lucide-react";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox, Field, Input, Textarea } from "@/components/ui/form";
import { Notice } from "@/components/ui/notice";
import { buttonClass } from "@/components/ui/button";
import { ActionForm, SubmitButton } from "@/components/forms/action-form";
import { getCurrentUser } from "@/server/auth/session";
import { deletionRequestedAt } from "@/server/services/account";
import { formatDate } from "@/lib/format";
import { requestDeletionAction, updateProfileAction } from "../actions";

export const metadata = { title: "Profil és adatok" };

export default async function ProfilePage() {
  const user = await getCurrentUser();
  if (!user) redirect("/belepes?next=/fiokom/profil");
  const deletion = await deletionRequestedAt(user.id);
  return (
    <div className="space-y-6">
      <h1 className="text-3xl">Profil és adatok</h1>
      <Card>
        <CardHeader><CardTitle>Személyes adatok</CardTitle></CardHeader>
        <CardBody>
          <ActionForm action={updateProfileAction} className="max-w-xl space-y-4">
            <Field label="E-mail cím" htmlFor="email" hint="Az e-mail cím módosításához írjon nekünk."><Input id="email" value={user.email} readOnly disabled /></Field>
            <Field label="Név" htmlFor="name" required><Input id="name" name="name" autoComplete="name" defaultValue={user.name} /></Field>
            <Field label="Telefonszám" htmlFor="phone"><Input id="phone" name="phone" type="tel" autoComplete="tel" defaultValue={user.phone ?? ""} /></Field>
            <Checkbox name="marketingOptIn" defaultChecked={user.marketingOptIn} label="Kérek e-mailes értesítést újdonságokról, akciókról (bármikor visszavonható)." />
            <SubmitButton>Mentés</SubmitButton>
          </ActionForm>
        </CardBody>
      </Card>

      <Card>
        <CardHeader><CardTitle>Adataim (GDPR)</CardTitle></CardHeader>
        <CardBody className="space-y-3">
          <p className="text-sm text-muted">Letöltheti a fiókjához tartozó összes személyes adatot géppel olvasható (JSON) formában: profil, címek, rendelések, tervek, kivitelezési projektek, feltöltések adatai, kedvencek.</p>
          <a href="/api/fiokom/adataim" className={buttonClass("outline", "md")} download><Download className="size-4" aria-hidden />Adataim letöltése (JSON)</a>
        </CardBody>
      </Card>

      <Card className="border-rust/25">
        <CardHeader><CardTitle className="flex items-center gap-2"><ShieldAlert className="size-5 text-rust" aria-hidden />Fiók törlése</CardTitle></CardHeader>
        <CardBody className="space-y-4">
          {deletion ? (
            <Notice kind="info" title="Törlési kérelme folyamatban">Kérelmét {formatDate(deletion, true)} időponttal rögzítettük. Munkatársunk 30 napon belül teljesíti, és e-mailben értesíti.</Notice>
          ) : (
            <>
              <p className="text-sm text-muted">A törlési kérelmet munkatársunk 30 napon belül teljesíti. A számviteli jogszabályok miatt a rendelésekhez és számlákhoz kapcsolódó adatokat a kötelező megőrzési ideig megőrizzük – ezeket a törlés nem érinti.</p>
              <ActionForm action={requestDeletionAction} className="max-w-xl space-y-4" confirm="Biztosan kéri fiókja törlését?">
                <Field label="Indoklás (nem kötelező)" htmlFor="reason"><Textarea id="reason" name="reason" rows={3} maxLength={1000} /></Field>
                <Checkbox name="confirm" label="Megerősítem, hogy kérem a fiókom és a hozzá tartozó személyes adataim törlését." />
                <SubmitButton variant="danger" pendingLabel="Küldés…">Törlési kérelem elküldése</SubmitButton>
              </ActionForm>
            </>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
