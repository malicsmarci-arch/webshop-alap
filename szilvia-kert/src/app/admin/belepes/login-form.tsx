"use client";
import { useActionState } from "react";
import { loginAction } from "../actions";

export function LoginForm() {
  const [state, action, pending] = useActionState(loginAction, null);
  return (
    <form action={action} className="mt-6">
      <label htmlFor="password" className="field-label">Jelszó</label>
      <input id="password" name="password" type="password" autoComplete="current-password" required className="input" aria-describedby={state?.error ? "login-hiba" : undefined} />
      {state?.error && <p id="login-hiba" role="alert" className="field-error">{state.error}</p>}
      <button type="submit" className="btn btn-dark mt-5 w-full" disabled={pending}>{pending ? "Belépés…" : "Belépés"}</button>
    </form>
  );
}
