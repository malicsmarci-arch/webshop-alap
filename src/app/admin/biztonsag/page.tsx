import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireStaffSession } from "@/server/auth/guards";
import { getSessionContext } from "@/server/auth/session";
import { db } from "@/server/db";
import { PageHeader } from "@/components/ui/misc";
import { Notice } from "@/components/ui/notice";
import { Section } from "@/components/admin/kit/ui";
import { RegenerateRecoveryCodes } from "@/components/forms/mfa-forms";
import { formatDate } from "@/lib/format";

export const metadata: Metadata = { title: "Biztonság" };

export default async function SecurityPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  // minden munkatársi szerepkör eléri; igazolt (második faktoros) munkamenet kell
  const user = await requireStaffSession();
  const ctx = await getSessionContext();
  if (!ctx) redirect("/belepes?next=/admin/biztonsag");
  const [remaining, sessions] = await Promise.all([
    db.mfaRecoveryCode.count({ where: { userId: user.id, usedAt: null } }),
    db.session.count({ where: { userId: user.id, expiresAt: { gt: new Date() } } }),
  ]);
  return (
    <div className="max-w-3xl space-y-6">
      <PageHeader eyebrow="Saját fiók" title="Biztonság" description={user.email} />
      {sp["keves-kod"] && <Notice kind="warning" title="Kevés helyreállító kód maradt">Helyreállító kóddal lépett be. Generáljon újakat, és mentse el őket.</Notice>}
      <Section title="Kétlépcsős belépés" description="A jelszó mellett a hitelesítő alkalmazás kódja is kell az admin felülethez.">
        {ctx.mfa.enabled ? (
          <div className="space-y-4 text-sm">
            <p>Bekapcsolva: <strong>{formatDate(user.mfaEnabledAt!, true)}</strong> · fel nem használt helyreállító kód: <strong data-testid="mfa-remaining">{remaining}</strong> · aktív munkamenet: {sessions}</p>
            <RegenerateRecoveryCodes />
            <p className="text-muted">Új telefon vagy elveszett eszköz esetén a tulajdonos a Felhasználók oldalon visszaállíthatja a kétlépcsős belépést; ezután a következő belépéskor újra be kell állítani.</p>
          </div>
        ) : (
          <p className="text-sm">Nincs bekapcsolva. <a className="link" href="/belepes/ketlepcsos/beallitas?next=/admin/biztonsag">Beállítás most</a></p>
        )}
      </Section>
    </div>
  );
}
