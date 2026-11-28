/**
 * Termékadmin szabályok – tiszta logika (dokumentumtípusok, jellemzők, URL-azonosító).
 */

export type DocumentKind = "SAFETY_SHEET" | "USER_GUIDE" | "CERTIFICATE" | "OTHER";

export const DOCUMENT_KIND_LABEL: Record<DocumentKind, string> = {
  SAFETY_SHEET: "Biztonsági adatlap",
  USER_GUIDE: "Használati útmutató",
  CERTIFICATE: "Tanúsítvány / megfelelőségi nyilatkozat",
  OTHER: "Egyéb",
};

export type AttributeValue = string | number | boolean;

/** Kulcs–érték jellemzők validálása (admin szerkesztő → Product.attributes JSON). */
export function normalizeAttributes(rows: Array<{ key: string; value: string }>): Record<string, AttributeValue> {
  const out: Record<string, AttributeValue> = {};
  const clean = rows.map((r) => ({ key: r.key.trim(), value: r.value.trim() })).filter((r) => r.key || r.value);
  if (clean.length > 40) throw new Error("Legfeljebb 40 jellemző adható meg.");
  for (const r of clean) {
    if (!r.key) throw new Error("Minden jellemzőhöz adjon meg nevet.");
    if (r.key.length > 60 || r.value.length > 200) throw new Error("A jellemző neve legfeljebb 60, értéke legfeljebb 200 karakter lehet.");
    if (r.key in out) throw new Error(`Ismétlődő jellemző: „${r.key}”.`);
    out[r.key] = r.value === "true" ? true : r.value === "false" ? false : /^-?\d+(\.\d+)?$/.test(r.value) && r.value.length < 12 ? Number(r.value) : r.value;
  }
  return out;
}

export function attributesToRows(attrs: unknown): Array<{ key: string; value: string }> {
  if (!attrs || typeof attrs !== "object" || Array.isArray(attrs)) return [];
  return Object.entries(attrs as Record<string, unknown>).map(([key, value]) => ({ key, value: typeof value === "object" ? JSON.stringify(value) : String(value) }));
}

export function slugify(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}
