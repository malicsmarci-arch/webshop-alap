"use client";
import { useFormAction } from "@/components/forms/use-form-action";
import Link from "next/link";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { registerPartnerAction } from "@/app/(shop)/partnereknek/regisztracio/actions";
import { track } from "@/components/analytics/track";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, Input, Select, Textarea } from "@/components/ui/form";
import { Notice } from "@/components/ui/notice";
import { PARTNER_TYPE_LABEL, PARTNER_TYPES } from "@/domain/partner/labels";

export function PartnerRegistrationForm() {
  const router = useRouter();
  const [state, onSubmit, pending] = useFormAction(registerPartnerAction);
  const fe = state && !state.ok ? state.fieldErrors ?? {} : {};
  useEffect(() => {
    if (state?.ok) {
      track("b2b_registration", { type: state.data.type });
      router.push("/partner");
      router.refresh();
    }
  }, [state, router]);
  const inv = (k: string, id = k) => ({ "aria-invalid": !!fe[k], "aria-describedby": fe[k] ? `${id}-error` : undefined });
  return (
    <form onSubmit={onSubmit} noValidate className="space-y-8">
      {state && !state.ok && <Notice kind="error">{state.error}</Notice>}
      <fieldset className="space-y-4">
        <legend className="mb-1 font-display text-xl">Cégadatok</legend>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Cégnév" htmlFor="companyName" required error={fe.companyName} className="sm:col-span-2"><Input id="companyName" name="companyName" autoComplete="organization" {...inv("companyName")} /></Field>
          <Field label="Adószám" htmlFor="taxNumber" required hint="Formátum: 12345678-1-12" error={fe.taxNumber}><Input id="taxNumber" name="taxNumber" inputMode="numeric" placeholder="12345678-1-12" {...inv("taxNumber")} /></Field>
          <Field label="Közösségi adószám" htmlFor="euVatNumber" hint="Nem kötelező, pl. HU12345678" error={fe.euVatNumber}><Input id="euVatNumber" name="euVatNumber" {...inv("euVatNumber")} /></Field>
          <Field label="Cégjegyzékszám" htmlFor="registrationNumber" hint="Nem kötelező" error={fe.registrationNumber}><Input id="registrationNumber" name="registrationNumber" /></Field>
          <Field label="Tevékenységi kör" htmlFor="type" required error={fe.type}>
            <Select id="type" name="type" defaultValue="" {...inv("type")}>
              <option value="" disabled>Válasszon…</option>
              {PARTNER_TYPES.map((t) => <option key={t} value={t}>{PARTNER_TYPE_LABEL[t]}</option>)}
            </Select>
          </Field>
          <Field label="Weboldal" htmlFor="website" hint="Nem kötelező – segíti az ellenőrzést." error={fe.website} className="sm:col-span-2"><Input id="website" name="website" inputMode="url" autoComplete="url" {...inv("website")} /></Field>
        </div>
      </fieldset>

      <fieldset className="space-y-4">
        <legend className="mb-1 font-display text-xl">Számlázási cím</legend>
        <div className="grid gap-4 sm:grid-cols-[9rem_1fr]">
          <Field label="Irányítószám" htmlFor="postalCode" required error={fe["billing.postalCode"]}><Input id="postalCode" name="postalCode" inputMode="numeric" maxLength={4} autoComplete="postal-code" {...inv("billing.postalCode", "postalCode")} /></Field>
          <Field label="Település" htmlFor="city" required error={fe["billing.city"]}><Input id="city" name="city" autoComplete="address-level2" {...inv("billing.city", "city")} /></Field>
          <Field label="Utca, házszám" htmlFor="street" required error={fe["billing.street"]} className="sm:col-span-2"><Input id="street" name="street" autoComplete="street-address" {...inv("billing.street", "street")} /></Field>
        </div>
      </fieldset>

      <fieldset className="space-y-4">
        <legend className="mb-1 font-display text-xl">Kapcsolattartó (adminisztrátor fiók)</legend>
        <p className="text-sm text-muted">Ezzel a fiókkal lép be a partneri portálra; később további ügyintézőket is felvehet.</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Név" htmlFor="contactName" required error={fe.contactName}><Input id="contactName" name="contactName" autoComplete="name" {...inv("contactName")} /></Field>
          <Field label="Telefonszám" htmlFor="phone" required error={fe.phone}><Input id="phone" name="phone" type="tel" autoComplete="tel" {...inv("phone")} /></Field>
          <Field label="E-mail cím" htmlFor="email" required error={fe.email}><Input id="email" name="email" type="email" autoComplete="email" {...inv("email")} /></Field>
          <Field label="Jelszó" htmlFor="password" required hint="Legalább 10 karakter, betű és szám." error={fe.password}><Input id="password" name="password" type="password" autoComplete="new-password" {...inv("password")} /></Field>
          <Field label="Üzenet (nem kötelező)" htmlFor="message" hint="Pl. milyen projektekhez, milyen mennyiségben rendelne." className="sm:col-span-2"><Textarea id="message" name="message" rows={3} maxLength={1000} /></Field>
        </div>
      </fieldset>

      <div className="space-y-3 border-t border-line pt-6">
        <Checkbox name="privacy" aria-invalid={!!fe.privacy} label={<>Elolvastam és elfogadom az <Link className="link" href="/info/adatkezelesi-tajekoztato">adatkezelési tájékoztatót</Link>.</>} />
        {fe.privacy && <p className="text-xs text-rust" role="alert">{fe.privacy}</p>}
        <Checkbox name="terms" aria-invalid={!!fe.terms} label={<>Elfogadom az <Link className="link" href="/info/aszf">ÁSZF</Link>-et; tudomásul veszem, hogy a partneri árak jóváhagyás után, üzleti célú vásárlásra érvényesek.</>} />
        {fe.terms && <p className="text-xs text-rust" role="alert">{fe.terms}</p>}
        <Button type="submit" size="lg" disabled={pending} className="w-full sm:w-auto">{pending ? "Regisztráció…" : "Regisztráció elküldése"}</Button>
      </div>
    </form>
  );
}
