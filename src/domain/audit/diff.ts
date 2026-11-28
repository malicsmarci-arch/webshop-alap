/** Auditnapló „előtte / utána” összehasonlítás – tiszta függvény. */
export type DiffKind = "added" | "removed" | "changed" | "same";

export interface DiffRow {
  path: string;
  kind: DiffKind;
  before?: unknown;
  after?: unknown;
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/** Lapított kulcs → érték térkép (tömbök és primitívek levélként kezelve). */
export function flatten(value: unknown, prefix = "", out: Record<string, unknown> = {}): Record<string, unknown> {
  if (isPlainObject(value)) {
    const keys = Object.keys(value);
    if (keys.length === 0 && prefix) out[prefix] = {};
    for (const k of keys) flatten(value[k], prefix ? `${prefix}.${k}` : k, out);
  } else if (prefix) out[prefix] = value;
  else if (value !== undefined && value !== null) out["(érték)"] = value;
  return out;
}

export function jsonDiff(before: unknown, after: unknown, includeSame = false): DiffRow[] {
  const a = flatten(before ?? {});
  const b = flatten(after ?? {});
  const keys = [...new Set([...Object.keys(a), ...Object.keys(b)])].sort();
  const rows: DiffRow[] = [];
  for (const path of keys) {
    const inA = path in a;
    const inB = path in b;
    if (inA && !inB) rows.push({ path, kind: "removed", before: a[path] });
    else if (!inA && inB) rows.push({ path, kind: "added", after: b[path] });
    else if (JSON.stringify(a[path]) !== JSON.stringify(b[path])) rows.push({ path, kind: "changed", before: a[path], after: b[path] });
    else if (includeSame) rows.push({ path, kind: "same", before: a[path], after: b[path] });
  }
  return rows;
}

export function formatDiffValue(v: unknown): string {
  if (v === undefined) return "–";
  if (v === null) return "null";
  if (typeof v === "string") return v;
  return JSON.stringify(v);
}
