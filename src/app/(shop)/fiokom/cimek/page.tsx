import { redirect } from "next/navigation";
import { Plus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Checkbox, Field, Input } from "@/components/ui/form";
import { EmptyState } from "@/components/ui/misc";
import { ActionForm, SubmitButton } from "@/components/forms/action-form";
import { getCurrentUser } from "@/server/auth/session";
import { myAddresses } from "@/server/services/account";
import { deleteAddressAction, saveAddressAction, setDefaultAddressAction } from "../actions";

export const metadata = { title: "Címek" };

type Addr = Awaited<ReturnType<typeof myAddresses>>[number];

function AddressFields({ a, prefix }: { a?: Addr; prefix: string }) {
  const id = (k: string) => `${prefix}-${k}`;
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {a && <input type="hidden" name="id" value={a.id} />}
      <Field label="Megnevezés" htmlFor={id("label")} hint="Pl. Otthon, Nyaraló"><Input id={id("label")} name="label" defaultValue={a?.label ?? ""} maxLength={60} /></Field>
      <Field label="Név" htmlFor={id("name")} required><Input id={id("name")} name="name" autoComplete="name" defaultValue={a?.name ?? ""} /></Field>
      <Field label="Cégnév" htmlFor={id("company")}><Input id={id("company")} name="company" autoComplete="organization" defaultValue={a?.company ?? ""} /></Field>
      <Field label="Telefon" htmlFor={id("phone")}><Input id={id("phone")} name="phone" type="tel" autoComplete="tel" defaultValue={a?.phone ?? ""} /></Field>
      <Field label="Irányítószám" htmlFor={id("postalCode")} required><Input id={id("postalCode")} name="postalCode" inputMode="numeric" maxLength={4} autoComplete="postal-code" defaultValue={a?.postalCode ?? ""} /></Field>
      <Field label="Település" htmlFor={id("city")} required><Input id={id("city")} name="city" autoComplete="address-level2" defaultValue={a?.city ?? ""} /></Field>
      <Field label="Utca, házszám" htmlFor={id("street")} required className="sm:col-span-2"><Input id={id("street")} name="street" autoComplete="street-address" defaultValue={a?.street ?? ""} /></Field>
      <Checkbox name="isDefault" defaultChecked={a?.isDefault} label="Alapértelmezett cím" className="sm:col-span-2" />
    </div>
  );
}

export default async function AddressesPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/belepes?next=/fiokom/cimek");
  const list = await myAddresses(user.id);
  return (
    <div className="space-y-6">
      <h1 className="text-3xl">Címek</h1>
      {list.length === 0 && <EmptyState title="Nincs mentett címe" description="A mentett címeket a pénztárban és az ajánlatkérésnél használhatja." />}
      <ul className="grid gap-4 lg:grid-cols-2">
        {list.map((a) => (
          <li key={a.id} className="rounded-[var(--radius-lg)] border border-line bg-white/70 p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-medium">{a.label || a.name} {a.isDefault && <Badge tone="success" className="ml-1">Alapértelmezett</Badge>}</p>
                <address className="mt-1 text-sm not-italic text-muted">{a.name}{a.company ? `, ${a.company}` : ""}<br />{a.postalCode} {a.city}, {a.street}{a.phone ? <><br />{a.phone}</> : null}</address>
              </div>
            </div>
            <details className="group mt-3">
              <summary className="cursor-pointer text-sm text-oak-dark hover:text-ink">Szerkesztés</summary>
              <div className="mt-3"><ActionForm action={saveAddressAction}><AddressFields a={a} prefix={a.id} /><SubmitButton size="sm">Mentés</SubmitButton></ActionForm></div>
            </details>
            <div className="mt-3 flex flex-wrap gap-2">
              {!a.isDefault && <ActionForm action={setDefaultAddressAction} className="space-y-0"><input type="hidden" name="id" value={a.id} /><SubmitButton size="sm" variant="ghost" pendingLabel="…">Legyen alapértelmezett</SubmitButton></ActionForm>}
              <ActionForm action={deleteAddressAction} confirm="Biztosan törli ezt a címet?" className="space-y-0"><input type="hidden" name="id" value={a.id} /><SubmitButton size="sm" variant="ghost" pendingLabel="Törlés…" className="text-rust">Törlés</SubmitButton></ActionForm>
            </div>
          </li>
        ))}
      </ul>
      <section className="rounded-[var(--radius-lg)] border border-line bg-white/70 p-5" aria-labelledby="uj-cim">
        <h2 id="uj-cim" className="mb-4 flex items-center gap-2 text-xl"><Plus className="size-5 text-oak-dark" aria-hidden />Új cím</h2>
        <ActionForm action={saveAddressAction} reset><AddressFields prefix="new" /><SubmitButton>Cím mentése</SubmitButton></ActionForm>
      </section>
    </div>
  );
}
