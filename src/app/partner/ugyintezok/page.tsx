import { Badge } from "@/components/ui/badge";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { Select } from "@/components/ui/form";
import { Notice } from "@/components/ui/notice";
import { PageHeader, Table } from "@/components/ui/misc";
import { ActionForm, SubmitButton } from "@/components/forms/action-form";
import { AddMemberForm } from "@/components/partner/add-member-form";
import { listMembers } from "@/server/services/partner";
import { partnerCan } from "@/domain/auth/permissions";
import { PARTNER_ROLE_HINT, PARTNER_ROLE_LABEL } from "@/domain/partner/labels";
import { formatDate } from "@/lib/format";
import { changeMemberRoleAction, removeMemberAction } from "../actions";
import { partnerPageContext } from "../context";

export const metadata = { title: "Ügyintézők" };

export default async function PartnerMembersPage() {
  const ctx = await partnerPageContext();
  if (!ctx) return null;
  if (!partnerCan(ctx.role, "manage_members"))
    return <Notice kind="warning" title="Nincs jogosultsága">Az ügyintézőket csak a cég adminisztrátora kezelheti.</Notice>;
  const members = await listMembers(ctx);
  const adminCount = members.filter((m) => m.role === "ADMIN").length;
  return (
    <div className="space-y-8">
      <PageHeader eyebrow={ctx.companyName} title="Ügyintézők" description="A cég nevében eljáró munkatársak és szerepköreik." />
      <ul className="grid gap-2 text-sm sm:grid-cols-3">
        {(["ADMIN", "BUYER", "VIEWER"] as const).map((r) => <li key={r} className="rounded-[var(--radius-md)] border border-line bg-white/60 px-4 py-3"><p className="font-medium">{PARTNER_ROLE_LABEL[r]}</p><p className="text-xs text-muted">{PARTNER_ROLE_HINT[r]}</p></li>)}
      </ul>
      <Table>
        <thead><tr><th scope="col">Név</th><th scope="col">E-mail</th><th scope="col">Utolsó belépés</th><th scope="col">Szerepkör</th><th scope="col" aria-label="Műveletek"></th></tr></thead>
        <tbody>
          {members.map((m) => {
            const lastAdmin = m.role === "ADMIN" && adminCount <= 1;
            const self = m.userId === ctx.user.id;
            return (
              <tr key={m.id}>
                <td className="font-medium">{m.user.name} {self && <Badge tone="oak">Ön</Badge>}</td>
                <td>{m.user.email}</td>
                <td className="tabular">{formatDate(m.user.lastLoginAt)}</td>
                <td>
                  <ActionForm action={changeMemberRoleAction} className="flex items-center gap-2 space-y-0">
                    <input type="hidden" name="memberId" value={m.id} />
                    <Select id={`role-${m.id}`} aria-label={`${m.user.name} szerepköre`} name="role" defaultValue={m.role} className="h-9 w-40 py-1 text-sm" disabled={lastAdmin}>
                      {(["ADMIN", "BUYER", "VIEWER"] as const).map((r) => <option key={r} value={r}>{PARTNER_ROLE_LABEL[r]}</option>)}
                    </Select>
                    {!lastAdmin && <SubmitButton size="sm" variant="ghost" pendingLabel="…">Mentés</SubmitButton>}
                  </ActionForm>
                  {lastAdmin && <p className="mt-1 text-xs text-muted">Utolsó adminisztrátor – nem módosítható</p>}
                </td>
                <td className="text-right">
                  {!lastAdmin && (
                    <ActionForm action={removeMemberAction} confirm={`Biztosan eltávolítja: ${m.user.name}? A hozzáférése azonnal megszűnik.`} className="space-y-0">
                      <input type="hidden" name="memberId" value={m.id} />
                      <SubmitButton size="sm" variant="ghost" pendingLabel="…" className="text-rust">Eltávolítás</SubmitButton>
                    </ActionForm>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </Table>
      <Card>
        <CardHeader><CardTitle>Új ügyintéző</CardTitle></CardHeader>
        <CardBody><AddMemberForm /></CardBody>
      </Card>
    </div>
  );
}
