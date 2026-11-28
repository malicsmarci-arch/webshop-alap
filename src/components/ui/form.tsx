import { Children, cloneElement, isValidElement, type ComponentProps, type ReactElement, type ReactNode } from "react";
import { cn } from "@/lib/cn";

const control =
  "w-full rounded-[var(--radius-md)] border border-stone bg-white px-3.5 py-2.5 text-[0.95rem] text-ink placeholder:text-muted/70 transition-colors focus:border-oak-dark focus:outline-none focus:ring-2 focus:ring-oak/25 disabled:bg-paper-2 aria-[invalid=true]:border-rust";

export function Input({ className, ...p }: ComponentProps<"input">) {
  return <input className={cn(control, "h-11", className)} {...p} />;
}
export function Textarea({ className, ...p }: ComponentProps<"textarea">) {
  return <textarea className={cn(control, "min-h-28", className)} {...p} />;
}
export function Select({ className, children, ...p }: ComponentProps<"select">) {
  return (
    <select className={cn(control, "h-11 appearance-none bg-[url('data:image/svg+xml;utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 width=%2212%22 height=%228%22><path d=%22M1 1l5 5 5-5%22 fill=%22none%22 stroke=%22%23625c53%22 stroke-width=%221.5%22/></svg>')] bg-[length:12px_8px] bg-[right_14px_center] bg-no-repeat pr-10", className)} {...p}>
      {children}
    </select>
  );
}

export function Field({ label, htmlFor, hint, error, required, children, className }: { label: string; htmlFor: string; hint?: ReactNode; error?: string; required?: boolean; children: ReactNode; className?: string }) {
  return (
    <div className={cn("space-y-1.5", className)}>
      <label htmlFor={htmlFor} className="block text-sm font-medium text-graphite">
        {label}
        {required && <span className="text-rust" aria-hidden> *</span>}
      </label>
      {withErrorAria(children, htmlFor, error, !!hint)}
      {hint && !error && <p id={`${htmlFor}-tipp`} className="text-xs text-muted">{hint}</p>}
      {error && <p className="text-xs text-rust" role="alert" id={`${htmlFor}-error`}>{error}</p>}
    </div>
  );
}

export function Checkbox({ label, className, ...p }: ComponentProps<"input"> & { label: ReactNode }) {
  return (
    <label className={cn("flex cursor-pointer items-start gap-3 text-sm text-graphite", className)}>
      <input type="checkbox" className="mt-0.5 size-4.5 shrink-0 rounded border-stone accent-[var(--color-oak-dark)]" {...p} />
      <span>{label}</span>
    </label>
  );
}

/** A mező vezérlőjére automatikusan ráteszi az aria-invalid / aria-describedby jelölést. */
function withErrorAria(children: ReactNode, id: string, error: string | undefined, hasHint: boolean): ReactNode {
  const only = Children.count(children) === 1 ? Children.toArray(children)[0] : null;
  if (!only || !isValidElement(only)) return children;
  const el = only as ReactElement<Record<string, unknown>>;
  const describedBy = error ? `${id}-error` : hasHint ? `${id}-tipp` : undefined;
  return cloneElement(el, {
    "aria-invalid": error ? true : (el.props["aria-invalid"] as boolean | undefined),
    "aria-describedby": [el.props["aria-describedby"], describedBy].filter(Boolean).join(" ") || undefined,
  });
}
