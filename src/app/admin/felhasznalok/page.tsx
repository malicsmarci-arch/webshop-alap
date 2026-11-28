import type { Metadata } from "next";
import { requireStaff } from "@/server/auth/guards";
import { listStaff, STAFF_ROLES } from "@/server/services/admin/users";
import { ROLE_PERMISSIONS, type StaffRole } from "@/domain/auth/permissions";
import { STAFF_ROLE_LABEL } from "@/domain/auth/staff-rules";
import { PageHeader, Table } from "@/components/ui/misc";
import { Badge, DemoBadge } from "@/components/ui/badge";
import { Input, Select } from "@/components/ui/form";
import { Notice } from "@/components/ui/notice";
import { ActionForm, FormField, SubmitButton } from "@/components/admin/kit/action-form";
import { Section } from "@/components/admin/kit/ui";
import { formatDate } from "@/lib/format";
import { changeRoleAction, createStaffAction, resetMfaAction, resetPasswordAction, setActiveAction } from "./actions";

export const metadata: Metadata = { title: "Felhasználók és szerepek" };

export default async function UsersPage() {
  const me = await requireStaff("users:manage");
  const staff = await listStaff();
  const activeOwners = staff.filter((s) => s.staffRole === "OWNER" && s.isActive).length;

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Rendszer" title="Felhasználók és szerepek" description="Belső munkatársak fiókjai. Csak tulajdonos kezelheti. Saját fiókját nem inaktiválhatja, és az utolsó aktív tulajdonos nem távolítható el." />

      <Table>
        <caption className="sr-only">Munkatársak</caption>
        <thead><tr><th scope="col">Munkatárs</th><th scope="col">Szerepkör</th><th scope="col">Állapot</th><th scope="col">Utolsó belépés</th><th scope="col">Műveletek</th></tr></thead>
        <tbody>
          {staff.map((s) => {
            const self = s.id === me.id;
            const lastOwner = s.staffRole === "OWNER" && s.isActive && activeOwners <= 1;
            return (
              <tr key={s.id} className="align-top">
                <td><div className="font-medium text-ink">{s.name}{self && <span className="ml-1 text-xs text-muted">(Ön)</span>}</div><div className="flex items-center gap-1 text-xs text-muted">{s.email}{s.isDemo && <DemoBadge label="DEMÓ" />}</div></td>
                <td>
                  {self || lastOwner ? (
                    <Badge tone="dark">{STAFF_ROLE_LABEL[s.staffRole as StaffRole] ?? "–"}</Badge>
                  ) : (
                    <ActionForm action={changeRoleAction} className="flex flex-wrap items-center gap-2" confirm="Módosítja a szerepkört? A munkatárs munkamenetei megszűnnek.">
                      <input type="hidden" name="id" value={s.id} />
                      <label htmlFor={`role-${s.id}`} className="sr-only">Szerepkör – {s.name}</label>
                      <Select id={`role-${s.id}`} name="role" defaultValue={s.staffRole ?? ""} className="h-9 w-40">{STAFF_ROLES.map((r) => <option key={r} value={r}>{STAFF_ROLE_LABEL[r]}</option>)}</Select>
                      <SubmitButton size="sm" variant="outline" pendingLabel="…">Mentés</SubmitButton>
                    </ActionForm>
                  )}
                  {lastOwner && <p className="mt-1 text-xs text-muted">Utolsó aktív tulajdonos</p>}
                </td>
                <td>{s.isActive ? <Badge tone="success">Aktív</Badge> : <Badge>Inaktív</Badge>}<div className="mt-1 text-xs text-muted">{s._count.sessions} munkamenet · 2FA: {s.mfaEnabledAt ? "bekapcsolva" : "nincs beállítva"}</div></td>
                <td className="whitespace-nowrap text-muted">{formatDate(s.lastLoginAt, true)}</td>
                <td>
                  <div className="flex flex-wrap gap-2">
                    {!self && !lastOwner && (
                      <ActionForm action={setActiveAction} confirm={s.isActive ? `Inaktiválja ${s.name} fiókját? Minden munkamenete azonnal megszűnik.` : `Újraaktiválja ${s.name} fiókját?`}>
                        <input type="hidden" name="id" value={s.id} />
                        <input type="hidden" name="active" value={s.isActive ? "0" : "1"} />
                        <SubmitButton size="sm" variant={s.isActive ? "danger" : "outline"} pendingLabel="…">{s.isActive ? "Inaktiválás" : "Újraaktiválás"}</SubmitButton>
                      </ActionForm>
                    )}
                    {s.isActive && !self && (
                      <ActionForm action={resetPasswordAction} confirm={`Új ideiglenes jelszót generál ${s.name} részére?`}>
                        <input type="hidden" name="id" value={s.id} />
                        <SubmitButton size="sm" variant="ghost" pendingLabel="…">Jelszó visszaállítása</SubmitButton>
                      </ActionForm>
                    )}
                    {s.mfaEnabledAt && !self && (
                      <ActionForm action={resetMfaAction} confirm={`Visszaállítja ${s.name} kétlépcsős belépését (elveszett eszköz)? Minden munkamenete megszűnik, és a következő belépéskor újra be kell állítania.`}>
                        <input type="hidden" name="id" value={s.id} />
                        <SubmitButton size="sm" variant="ghost" pendingLabel="…">2FA visszaállítása</SubmitButton>
                      </ActionForm>
                    )}
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </Table>

      <div className="grid gap-6 xl:grid-cols-2">
        <Section title="Új munkatárs" description="Ideiglenes jelszót generálunk, amely csak egyszer jelenik meg. E-mail nem megy ki.">
          <ActionForm action={createStaffAction} className="space-y-3" resetOnSuccess>
            <FormField label="Név" name="name" htmlFor="name" required><Input id="name" name="name" autoComplete="off" /></FormField>
            <FormField label="E-mail cím" name="email" htmlFor="email" required><Input id="email" name="email" type="email" autoComplete="off" /></FormField>
            <FormField label="Szerepkör" name="role" htmlFor="role" required>
              <Select id="role" name="role" defaultValue="SALES">{STAFF_ROLES.map((r) => <option key={r} value={r}>{STAFF_ROLE_LABEL[r]}</option>)}</Select>
            </FormField>
            <SubmitButton pendingLabel="Létrehozás…">Munkatárs létrehozása</SubmitButton>
          </ActionForm>
        </Section>
        <Section title="Szerepkörök jogosultságai">
          <Notice kind="info" className="mb-3">A felület csak elrejti a nem elérhető funkciókat; minden műveletet a szerver is ellenőriz.</Notice>
          <dl className="space-y-3 text-sm">
            {(Object.keys(ROLE_PERMISSIONS) as StaffRole[]).map((r) => (
              <div key={r}><dt className="font-medium text-ink">{STAFF_ROLE_LABEL[r]}</dt><dd className="mt-0.5 text-xs leading-relaxed text-muted">{[...ROLE_PERMISSIONS[r]].join(", ")}</dd></div>
            ))}
          </dl>
        </Section>
      </div>
    </div>
  );
}
