"use client";
import Link from "next/link";
import { useFormAction } from "./use-form-action";
import { loginAction, registerAction } from "@/app/actions/auth";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, Input } from "@/components/ui/form";
import { Notice } from "@/components/ui/notice";

export function LoginForm({ next }: { next?: string }) {
  const [state, onSubmit, pending, formAction] = useFormAction(loginAction);
  return (
    <form action={formAction} onSubmit={onSubmit} className="space-y-4" noValidate>
      {state && !state.ok && <Notice kind="error">{state.error}</Notice>}
      <input type="hidden" name="next" value={next ?? ""} />
      <Field label="E-mail cím" htmlFor="email" required><Input id="email" name="email" type="email" autoComplete="email" required /></Field>
      <Field label="Jelszó" htmlFor="password" required><Input id="password" name="password" type="password" autoComplete="current-password" required /></Field>
      <Button type="submit" className="w-full" disabled={pending}>{pending ? "Belépés…" : "Belépés"}</Button>
      <p className="text-center text-sm text-muted">Nincs még fiókja? <Link className="link" href="/regisztracio">Regisztráció</Link> · <Link className="link" href="/partnereknek/regisztracio">Partneri regisztráció</Link></p>
    </form>
  );
}

export function RegisterForm() {
  const [state, onSubmit, pending, formAction] = useFormAction(registerAction);
  const fe = state && !state.ok ? state.fieldErrors ?? {} : {};
  return (
    <form action={formAction} onSubmit={onSubmit} className="space-y-4" noValidate>
      {state && !state.ok && <Notice kind="error">{state.error}</Notice>}
      <Field label="Teljes név" htmlFor="name" required error={fe.name}><Input id="name" name="name" autoComplete="name" /></Field>
      <Field label="E-mail cím" htmlFor="email" required error={fe.email}><Input id="email" name="email" type="email" autoComplete="email" /></Field>
      <Field label="Jelszó" htmlFor="password" required hint="Legalább 10 karakter, betű és szám." error={fe.password}><Input id="password" name="password" type="password" autoComplete="new-password" /></Field>
      <Checkbox name="privacy" label={<>Elolvastam és elfogadom az <Link className="link" href="/info/adatkezelesi-tajekoztato">adatkezelési tájékoztatót</Link>.</>} />
      {fe.privacy && <p className="text-xs text-rust">{fe.privacy}</p>}
      <Checkbox name="marketing" label="Kérek értesítést újdonságokról (bármikor visszavonható)." />
      <Button type="submit" className="w-full" disabled={pending}>{pending ? "Fiók létrehozása…" : "Fiók létrehozása"}</Button>
    </form>
  );
}
