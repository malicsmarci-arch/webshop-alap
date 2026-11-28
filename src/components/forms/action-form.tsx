"use client";
import { createContext, useContext, useEffect, useRef, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { useRouter } from "next/navigation";
import type { ActionResult } from "@/server/errors";
import { useFormAction } from "./use-form-action";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import { cn } from "@/lib/cn";

type FormAction = (prev: unknown, form: FormData) => Promise<ActionResult<unknown>>;

const PendingContext = createContext(false);

/**
 * Általános Server Action űrlap: egységes hiba- és sikerüzenet, opcionális
 * visszaállítás és frissítés. A gyermekek lehetnek szerveren renderelt mezők is.
 */
export function ActionForm({
  action,
  children,
  className,
  reset = false,
  refresh = true,
  compact = false,
  confirm,
  id,
  showSuccess = true,
}: {
  action: FormAction;
  children: ReactNode;
  className?: string;
  reset?: boolean;
  refresh?: boolean;
  compact?: boolean;
  confirm?: string;
  id?: string;
  showSuccess?: boolean;
}) {
  const [state, submit, pending] = useFormAction(action);
  const ref = useRef<HTMLFormElement>(null);
  const router = useRouter();
  useEffect(() => {
    if (state?.ok) {
      if (reset) ref.current?.reset();
      if (refresh) router.refresh();
    }
  }, [state, reset, refresh, router]);
  const fe = state && !state.ok ? state.fieldErrors ?? {} : {};
  const feList = Object.entries(fe);
  return (
    <form
      ref={ref}
      id={id}
      noValidate
      aria-busy={pending}
      className={cn(compact ? "contents" : "space-y-3", className)}
      onSubmit={(e) => {
        if (confirm && !window.confirm(confirm)) {
          e.preventDefault();
          return;
        }
        submit(e);
      }}
    >
      <PendingContext.Provider value={pending}>{children}</PendingContext.Provider>
      {state && !state.ok && (
        <Notice kind="error" className={compact ? "mt-2 w-full" : "col-span-full basis-full"}>
          {state.error}
          {feList.length > 0 && (
            <ul className="mt-1 list-disc pl-4">
              {feList.map(([k, v]) => <li key={k}>{v}</li>)}
            </ul>
          )}
        </Notice>
      )}
      {state?.ok && state.message && !compact && showSuccess && <Notice kind="success" className="col-span-full basis-full">{state.message}</Notice>}
    </form>
  );
}

export function SubmitButton({ children, pendingLabel, variant, size = "md", className, name, value, disabled }: { children: ReactNode; pendingLabel?: string; variant?: "primary" | "secondary" | "ghost" | "outline" | "danger" | "oak"; size?: "sm" | "md" | "lg"; className?: string; name?: string; value?: string; disabled?: boolean }) {
  const { pending: formPending } = useFormStatus();
  const pending = useContext(PendingContext) || formPending;
  return (
    <Button type="submit" variant={variant} size={size} className={className} name={name} value={value} disabled={pending || disabled} aria-busy={pending}>
      {pending ? pendingLabel ?? "Mentés…" : children}
    </Button>
  );
}
