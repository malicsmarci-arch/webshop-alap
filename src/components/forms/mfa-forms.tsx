"use client";
import Link from "next/link";
import { useState } from "react";
import { useFormAction } from "./use-form-action";
import { confirmMfaEnrollmentAction, regenerateRecoveryCodesAction, verifyMfaAction } from "@/app/actions/mfa";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/form";
import { Notice } from "@/components/ui/notice";

function RecoveryCodes({ codes }: { codes: string[] }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="space-y-3" data-testid="recovery-codes">
      <Notice kind="warning" title="Helyreállító kódok – csak most jelennek meg">
        Mentse el őket jelszókezelőbe vagy nyomtassa ki. Ha a telefonja elvész, ezekkel léphet be; mindegyik egyszer használható.
      </Notice>
      <ul className="grid grid-cols-2 gap-2 rounded-[var(--radius-md)] border border-line bg-white p-4 font-mono text-sm">
        {codes.map((c) => <li key={c}>{c}</li>)}
      </ul>
      <Button type="button" variant="outline" size="sm" onClick={() => navigator.clipboard?.writeText(codes.join("\n")).then(() => setCopied(true))}>{copied ? "Vágólapra másolva" : "Kódok másolása"}</Button>
    </div>
  );
}

export function MfaEnrollForm({ next, alreadyEnabled = false }: { next?: string; alreadyEnabled?: boolean }) {
  const [state, onSubmit, pending, formAction] = useFormAction(confirmMfaEnrollmentAction);
  if (!state?.ok && alreadyEnabled)
    return <Notice kind="info" title="A kétlépcsős belépés már be van kapcsolva">Helyreállító kódokat a <Link className="link" href="/admin/biztonsag">Biztonság</Link> oldalon generálhat.</Notice>;
  if (state?.ok)
    return (
      <div className="space-y-4">
        <Notice kind="success" title="A kétlépcsős belépés bekapcsolva">Mostantól a jelszó után a hitelesítő alkalmazás kódját is kérjük.</Notice>
        <RecoveryCodes codes={state.data.recoveryCodes} />
        <Link className="link" href={state.data.next} data-testid="mfa-continue">Elmentettem a kódokat – tovább</Link>
      </div>
    );
  return (
    <form action={formAction} onSubmit={onSubmit} className="space-y-4" noValidate>
      {state && !state.ok && <Notice kind="error">{state.error}</Notice>}
      <input type="hidden" name="next" value={next ?? ""} />
      <Field label="Az alkalmazásban megjelenő 6 jegyű kód" htmlFor="code" required>
        <Input id="code" name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]*" maxLength={7} required />
      </Field>
      <Button type="submit" className="w-full" disabled={pending}>{pending ? "Ellenőrzés…" : "Bekapcsolás"}</Button>
    </form>
  );
}

export function MfaVerifyForm({ next }: { next?: string }) {
  const [state, onSubmit, pending, formAction] = useFormAction(verifyMfaAction);
  const [recovery, setRecovery] = useState(false);
  return (
    <form action={formAction} onSubmit={onSubmit} className="space-y-4" noValidate>
      {state && !state.ok && <Notice kind="error">{state.error}</Notice>}
      <input type="hidden" name="next" value={next ?? ""} />
      {recovery ? (
        <Field label="Helyreállító kód (pl. abcd-2345)" htmlFor="code" required>
          <Input id="code" name="code" autoComplete="off" maxLength={20} required />
        </Field>
      ) : (
        <Field label="A hitelesítő alkalmazás 6 jegyű kódja" htmlFor="code" required>
          <Input id="code" name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]*" maxLength={7} required autoFocus />
        </Field>
      )}
      <Button type="submit" className="w-full" disabled={pending}>{pending ? "Ellenőrzés…" : "Belépés"}</Button>
      <button type="button" className="link text-sm" onClick={() => setRecovery((r) => !r)}>{recovery ? "Inkább az alkalmazás kódját adom meg" : "Nincs nálam a telefon – helyreállító kódot használok"}</button>
    </form>
  );
}

export function RegenerateRecoveryCodes() {
  const [codes, setCodes] = useState<string[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  if (codes) return <RecoveryCodes codes={codes} />;
  return (
    <div className="space-y-2">
      {error && <Notice kind="error">{error}</Notice>}
      <Button
        type="button"
        variant="outline"
        disabled={pending}
        onClick={async () => {
          if (!confirm("Új helyreállító kódokat generál? A korábbiak azonnal érvénytelenné válnak.")) return;
          setPending(true);
          const r = await regenerateRecoveryCodesAction();
          setPending(false);
          if (r.ok) setCodes(r.data.recoveryCodes);
          else setError(r.error);
        }}
      >
        {pending ? "Generálás…" : "Új helyreállító kódok"}
      </Button>
    </div>
  );
}
