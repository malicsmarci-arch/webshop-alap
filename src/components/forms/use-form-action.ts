"use client";
import { startTransition, useActionState, useEffect, useRef, type FormEvent } from "react";

/** Hibás beküldés után: fókusz és görgetés az első hibás mezőre (különben a hibaüzenetre). */
export function focusFirstError(root: HTMLElement | null) {
  if (!root) return;
  const el = root.querySelector<HTMLElement>('[aria-invalid="true"]') ?? root.querySelector<HTMLElement>('[role="alert"]');
  if (!el) return;
  el.scrollIntoView({ block: "center", behavior: "smooth" });
  if (el.getAttribute("role") === "alert") { el.setAttribute("tabindex", "-1"); }
  el.focus({ preventScroll: true });
}

/**
 * useActionState + kézi beküldés: React 19 a `<form action>` után automatikusan
 * alaphelyzetbe állítja az űrlapot – hibás beküldésnél ez elvesztené a kitöltött
 * mezőket. Itt onSubmit-tal küldünk, így a mezők megmaradnak.
 */
export function useFormAction<S>(action: (prev: S | null, form: FormData) => Promise<S>) {
  const [state, run, pending] = useActionState<S | null, FormData>(action, null);
  const formRef = useRef<HTMLFormElement | null>(null);
  useEffect(() => {
    const st = state as { ok?: boolean } | null;
    if (st && st.ok === false) requestAnimationFrame(() => focusFirstError(formRef.current));
  }, [state]);
  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    formRef.current = e.currentTarget;
    const submitter = (e.nativeEvent as SubmitEvent).submitter as HTMLElement | null;
    const fd = new FormData(e.currentTarget, submitter && submitter.getAttribute("name") ? submitter : undefined);
    startTransition(() => run(fd));
  };
  // 4. elem: a szerverakció – `<form action>`-ként átadva JavaScript nélkül is POST-tal működik
  return [state, onSubmit, pending, run] as const;
}
