"use client";
import { createContext, useActionState, useContext, useEffect, useRef, useTransition, type FormEvent, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/form";
import { Notice } from "@/components/ui/notice";
import { cn } from "@/lib/cn";

export type FormActionResult = { ok: true; data?: unknown; message?: string } | { ok: false; error: string; fieldErrors?: Record<string, string> };
export type FormAction = (prev: FormActionResult | null, form: FormData) => Promise<FormActionResult>;

const Ctx = createContext<{ fieldErrors: Record<string, string>; pending: boolean }>({ fieldErrors: {}, pending: false });

/**
 * Admin űrlap Server Actionhöz: egységes hiba-/sikerüzenet, mezőszintű hibák,
 * és NEM üríti ki a mezőket hiba esetén (a React 19 automatikus form-reset helyett
 * kézi beküldés). `resetOnSuccess` új tétel felvételénél hasznos.
 */
export function ActionForm({ action, children, className, resetOnSuccess = false, confirm, compact = false, id }: { action: FormAction; children: ReactNode; className?: string; resetOnSuccess?: boolean; confirm?: string; compact?: boolean; id?: string }) {
  const [state, run, pending] = useActionState(action, null);
  const [, startTransition] = useTransition();
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.ok && resetOnSuccess) ref.current?.reset();
  }, [state, resetOnSuccess]);
  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (confirm && !window.confirm(confirm)) return;
    const fd = new FormData(e.currentTarget);
    const submitter = (e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
    if (submitter?.name) fd.set(submitter.name, submitter.value);
    startTransition(() => run(fd));
  };
  const fieldErrors = state && !state.ok ? (state.fieldErrors ?? {}) : {};
  return (
    <Ctx.Provider value={{ fieldErrors, pending }}>
      <form ref={ref} id={id} onSubmit={onSubmit} className={className} noValidate aria-busy={pending}>
        {children}
        {state && (
          <div className={cn(compact ? "mt-2" : "mt-3")} aria-live="polite">
            {state.ok ? (
              state.message ? <Notice kind="success">{state.message}</Notice> : null
            ) : (
              <Notice kind="error" title={Object.keys(fieldErrors).length ? state.error : undefined}>
                {Object.keys(fieldErrors).length ? <ul className="list-disc pl-4">{Object.entries(fieldErrors).map(([k, v]) => <li key={k}>{v}</li>)}</ul> : state.error}
              </Notice>
            )}
          </div>
        )}
      </form>
    </Ctx.Provider>
  );
}

/** Field + mezőszintű hiba az ActionForm állapotából. */
export function FormField({ label, name, htmlFor, hint, required, className, children }: { label: string; name: string; htmlFor?: string; hint?: ReactNode; required?: boolean; className?: string; children: ReactNode }) {
  const { fieldErrors } = useContext(Ctx);
  return (
    <Field label={label} htmlFor={htmlFor ?? name} hint={hint} required={required} error={fieldErrors[name]} className={className}>
      {children}
    </Field>
  );
}

export function SubmitButton({ children, pendingText = "Mentés…", variant = "primary", size = "sm", name, value, className }: { children: ReactNode; pendingText?: string; variant?: "primary" | "secondary" | "outline" | "danger" | "oak" | "ghost"; size?: "sm" | "md"; name?: string; value?: string; className?: string }) {
  const { pending } = useContext(Ctx);
  return (
    <Button type="submit" variant={variant} size={size} disabled={pending} name={name} value={value} className={className}>
      {pending ? pendingText : children}
    </Button>
  );
}
