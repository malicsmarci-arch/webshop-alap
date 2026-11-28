import { isDeployedEnv } from "@/config/runtime";

/**
 * Munkatársi kétlépcsős belépés – mikor kötelező, és igazolt-e a munkamenet.
 * A tulajdonos döntése (2026-11-22): alapból NEM kötelező, se stagingben, se productionben.
 *  - Aki bekapcsolta (önkéntes 2FA), annál mindig kötelező a kód.
 *  - `STAFF_MFA_REQUIRED=true` telepített környezetben (staging, production) minden munkatársra
 *    kötelezővé teszi – a funkció egy kapcsolással visszaállítható.
 * Vásárlói és partneri fióknál nem kötelező.
 */
export type MfaState = { required: boolean; enabled: boolean; verified: boolean };

export function staffMfaMandatory(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.STAFF_MFA_REQUIRED === "true" && isDeployedEnv(env);
}

export function mfaRequired(u: { kind: string; mfaEnabledAt: Date | null }, env: NodeJS.ProcessEnv = process.env): boolean {
  return u.kind === "STAFF" && (u.mfaEnabledAt !== null || staffMfaMandatory(env));
}

export function mfaState(u: { kind: string; mfaEnabledAt: Date | null }, sessionVerifiedAt: Date | null, env: NodeJS.ProcessEnv = process.env): MfaState {
  const required = mfaRequired(u, env);
  return { required, enabled: u.mfaEnabledAt !== null, verified: !required || sessionVerifiedAt !== null };
}
