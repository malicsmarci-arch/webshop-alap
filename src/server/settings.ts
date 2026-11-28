import "server-only";
import { db } from "./db";

export const SETTING_DEFAULTS = {
  "shop.contactEmail": { value: "info@example.hu", description: "Ügyfélszolgálati e-mail cím (lábléc, levelek) – a valódi címre cserélendő", isPlaceholder: true },
  "shop.dispatchCutoff": { value: "14:00", description: "Aznapi feladás határideje (tájékoztató szöveg)", isPlaceholder: true },
} as const;

export type SettingKey = keyof typeof SETTING_DEFAULTS;

export async function getSetting<T = unknown>(key: SettingKey): Promise<T> {
  const s = await db.setting.findUnique({ where: { key } });
  return (s?.value ?? SETTING_DEFAULTS[key].value) as T;
}
