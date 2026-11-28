"use client";
import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/form";

/** Kulcs–érték jellemzőszerkesztő; a sorokat JSON-ként küldi a `rows` mezőben. */
export function AttributesEditor({ initial }: { initial: Array<{ key: string; value: string }> }) {
  const [rows, setRows] = useState(initial.length ? initial : [{ key: "", value: "" }]);
  const update = (i: number, patch: Partial<{ key: string; value: string }>) => setRows((r) => r.map((row, j) => (j === i ? { ...row, ...patch } : row)));
  return (
    <div className="space-y-2">
      <input type="hidden" name="rows" value={JSON.stringify(rows)} />
      <div className="hidden grid-cols-[1fr_1.4fr_auto] gap-2 text-xs font-medium text-muted sm:grid" aria-hidden><span>Jellemző</span><span>Érték</span><span className="w-9" /></div>
      {rows.map((row, i) => (
        <div key={i} className="grid grid-cols-[1fr_auto] gap-2 sm:grid-cols-[1fr_1.4fr_auto]">
          <Input aria-label={`${i + 1}. jellemző neve`} value={row.key} onChange={(e) => update(i, { key: e.target.value })} placeholder="pl. Teljes vastagság" maxLength={60} className="h-10" />
          <Input aria-label={`${i + 1}. jellemző értéke`} value={row.value} onChange={(e) => update(i, { value: e.target.value })} placeholder="pl. ≈ 9 mm" maxLength={200} className="order-3 col-span-2 h-10 sm:order-none sm:col-span-1" />
          <Button type="button" variant="ghost" size="sm" className="w-9 px-0" aria-label={`${i + 1}. jellemző törlése`} onClick={() => setRows((r) => (r.length > 1 ? r.filter((_, j) => j !== i) : [{ key: "", value: "" }]))}><Trash2 className="size-4" aria-hidden /></Button>
        </div>
      ))}
      <Button type="button" variant="outline" size="sm" onClick={() => setRows((r) => [...r, { key: "", value: "" }])}><Plus className="size-4" aria-hidden /> Új jellemző</Button>
    </div>
  );
}
