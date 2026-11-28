"use client";
import { useFormAction } from "@/components/forms/use-form-action";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Copy, KeyRound } from "lucide-react";
import { addMemberAction } from "@/app/partner/actions";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/form";
import { Notice } from "@/components/ui/notice";
import { PARTNER_ROLE_HINT, PARTNER_ROLE_LABEL } from "@/domain/partner/labels";

export function AddMemberForm() {
  const [state, onSubmit, pending] = useFormAction(addMemberAction);
  const [copied, setCopied] = useState(false);
  const ref = useRef<HTMLFormElement>(null);
  const router = useRouter();
  useEffect(() => {
    if (state?.ok) {
      ref.current?.reset();
      router.refresh();
    }
  }, [state, router]);
  const fe = state && !state.ok ? state.fieldErrors ?? {} : {};
  return (
    <div className="space-y-4">
      {state?.ok && (
        <Notice kind="success" title="Ügyintéző felvéve">
          <p>Belépési e-mail: <strong>{state.data.email}</strong></p>
          <p className="mt-2 flex flex-wrap items-center gap-2"><KeyRound className="size-4" aria-hidden />Ideiglenes jelszó: <code className="rounded bg-white px-2 py-0.5 font-mono text-ink">{state.data.tempPassword}</code>
            <button type="button" className="inline-flex items-center gap-1 text-xs underline" onClick={async () => { try { await navigator.clipboard.writeText(state.data.tempPassword); setCopied(true); } catch { /* nincs vágólap */ } }}>{copied ? <Check className="size-3.5" aria-hidden /> : <Copy className="size-3.5" aria-hidden />}{copied ? "Másolva" : "Másolás"}</button>
          </p>
          <p className="mt-2 text-xs">A jelszó csak most jelenik meg – biztonságos csatornán adja át, és kérje meg az ügyintézőt, hogy első belépéskor változtassa meg.</p>
        </Notice>
      )}
      {state && !state.ok && <Notice kind="error">{state.error}</Notice>}
      <form ref={ref} onSubmit={onSubmit} noValidate className="grid gap-4 sm:grid-cols-2">
        <Field label="Név" htmlFor="m-name" required error={fe.name}><Input id="m-name" name="name" autoComplete="off" /></Field>
        <Field label="E-mail cím" htmlFor="m-email" required error={fe.email}><Input id="m-email" name="email" type="email" autoComplete="off" /></Field>
        <Field label="Telefon" htmlFor="m-phone" error={fe.phone}><Input id="m-phone" name="phone" type="tel" autoComplete="off" /></Field>
        <Field label="Szerepkör" htmlFor="m-role" required error={fe.role}>
          <Select id="m-role" name="role" defaultValue="BUYER">
            {(["ADMIN", "BUYER", "VIEWER"] as const).map((r) => <option key={r} value={r}>{PARTNER_ROLE_LABEL[r]} – {PARTNER_ROLE_HINT[r]}</option>)}
          </Select>
        </Field>
        <div className="sm:col-span-2"><Button type="submit" disabled={pending}>{pending ? "Felvétel…" : "Ügyintéző felvétele"}</Button></div>
      </form>
    </div>
  );
}
