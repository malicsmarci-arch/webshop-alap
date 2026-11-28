"use client";
import { createContext, startTransition, useActionState, useContext, useEffect, useRef, type FormEvent, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/form";
import { Notice } from "@/components/ui/notice";
import { cn } from "@/lib/cn";
import type { ActionResult } from "@/server/errors";

/** Az admin actionök opcionális visszatérési adatai, amelyeket az űrlap általánosan megjelenít. */
export interface FormPayload {
  warnings?: string[];
  /** egyszer megjelenítendő érték (pl. ideiglenes jelszó) */
  reveal?: { label: string; value: string; note?: string };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type FormAction = (prev: ActionResult<any> | null, form: FormData) => Promise<ActionResult<any>>;

const Ctx = createContext<{ pending: boolean; fieldErrors: Record<string, string> }>({ pending: false, fieldErrors: {} });

/**
 * Admin űrlap: `useActionState` + egységes visszajelzés. Az automatikus React-űrlapürítést
 * elkerüljük (hiba esetén a beírt adat megmarad); `resetOnSuccess` esetén siker után ürít.
 * A beküldő gomb `name`/`value` értéke is bekerül (több műveletgombos űrlapokhoz).
 */
export function ActionForm({
  action,
  children,
  className,
  confirm,
  resetOnSuccess = false,
  hideNotices = false,
  id,
  "aria-label": ariaLabel,
}: {
  action: FormAction;
  children: ReactNode;
  className?: string;
  confirm?: string;
  resetOnSuccess?: boolean;
  hideNotices?: boolean;
  id?: string;
  "aria-label"?: string;
}) {
  const [state, formAction, pending] = useActionState(action, null);
  const ref = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state?.ok && resetOnSuccess) ref.current?.reset();
  }, [state, resetOnSuccess]);

  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (confirm && !window.confirm(confirm)) return;
    const submitter = (e.nativeEvent as SubmitEvent).submitter as HTMLElement | null;
    const fd = new FormData(e.currentTarget, submitter && (submitter instanceof HTMLButtonElement || submitter instanceof HTMLInputElement) ? submitter : undefined);
    startTransition(() => formAction(fd));
  };

  const fieldErrors = state && !state.ok ? (state.fieldErrors ?? {}) : {};
  const payload = (state?.ok ? state.data : null) as FormPayload | null | undefined;

  return (
    <Ctx.Provider value={{ pending, fieldErrors }}>
      <form ref={ref} id={id} onSubmit={onSubmit} className={className} aria-label={ariaLabel} aria-busy={pending} noValidate>
        {children}
        {!hideNotices && state && (
          <div className="mt-3 space-y-2" aria-live="polite">
            {!state.ok && (
              <Notice kind="error">
                {state.error}
                {Object.keys(fieldErrors).length > 0 && (
                  <ul className="mt-1 list-disc pl-4">
                    {Object.entries(fieldErrors).map(([k, v]) => (
                      <li key={k}>{v}</li>
                    ))}
                  </ul>
                )}
              </Notice>
            )}
            {state.ok && state.message && <Notice kind="success">{state.message}</Notice>}
            {payload?.warnings?.map((w) => (
              <Notice key={w} kind="warning">{w}</Notice>
            ))}
            {payload?.reveal && (
              <Notice kind="warning" title={payload.reveal.label}>
                <code className="mt-1 block rounded bg-white px-3 py-2 font-mono text-base text-ink select-all">{payload.reveal.value}</code>
                {payload.reveal.note && <p className="mt-1">{payload.reveal.note}</p>}
              </Notice>
            )}
          </div>
        )}
      </form>
    </Ctx.Provider>
  );
}

export function SubmitButton({ children, pendingLabel = "Mentés…", variant = "primary", size = "md", className, name, value, disabled }: { children: ReactNode; pendingLabel?: string; variant?: "primary" | "secondary" | "outline" | "danger" | "oak" | "ghost"; size?: "sm" | "md" | "lg"; className?: string; name?: string; value?: string; disabled?: boolean }) {
  const { pending } = useContext(Ctx);
  return (
    <Button type="submit" variant={variant} size={size} className={className} name={name} value={value} disabled={pending || disabled} aria-disabled={pending || disabled}>
      {pending ? pendingLabel : children}
    </Button>
  );
}

/** Mező címkével + a szerver által visszaadott mezőhibával (a `name` alapján). */
export function FormField({ label, name, htmlFor, hint, required, children, className }: { label: string; name: string; htmlFor?: string; hint?: ReactNode; required?: boolean; children: ReactNode; className?: string }) {
  const { fieldErrors } = useContext(Ctx);
  return (
    <Field label={label} htmlFor={htmlFor ?? name} hint={hint} required={required} error={fieldErrors[name]} className={cn(className)}>
      {children}
    </Field>
  );
}
