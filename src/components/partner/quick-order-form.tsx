"use client";
import { useFormAction } from "@/components/forms/use-form-action";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ClipboardPaste, Plus, Trash2 } from "lucide-react";
import { quickOrderAction } from "@/app/partner/actions";
import { Button, ButtonLink } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/form";
import { Notice } from "@/components/ui/notice";

interface Row { key: number; sku: string; quantity: string }
let seq = 0;
const empty = (): Row => ({ key: ++seq, sku: "", quantity: "" });

/** Sorok beillesztése Excelből / szövegből: „CIKKSZÁM mennyiség” (tab, pontosvessző, vessző vagy szóköz). */
function parsePaste(text: string): Row[] {
  return text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => {
      const m = l.match(/^(\S+?)[\t;, ]+(\d+)\s*$/);
      return m ? { key: ++seq, sku: m[1], quantity: m[2] } : { key: ++seq, sku: l.split(/[\t;, ]/)[0], quantity: "1" };
    });
}

export function QuickOrderForm({ skus }: { skus: Array<{ sku: string; label: string }> }) {
  const router = useRouter();
  const [state, onSubmit, pending] = useFormAction(quickOrderAction);
  const [rows, setRows] = useState<Row[]>(() => [empty(), empty(), empty()]);
  const [paste, setPaste] = useState("");
  const [showPaste, setShowPaste] = useState(false);
  useEffect(() => {
    if (state?.ok) {
      setRows([empty(), empty(), empty()]);
      router.refresh();
    }
  }, [state, router]);
  const update = (key: number, patch: Partial<Row>) => setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const fe = state && !state.ok ? state.fieldErrors ?? {} : {};
  return (
    <div className="space-y-6">
      {state?.ok && (
        <Notice kind="success" title={`${state.data.added.length} tétel a kosárba került`}>
          <ul className="mt-1 list-disc pl-4">{state.data.added.map((a) => <li key={a.sku}>{a.quantity} × {a.name} <span className="tabular">({a.sku})</span></li>)}</ul>
          <div className="mt-3"><ButtonLink href="/kosar" size="sm">Tovább a kosárhoz</ButtonLink></div>
        </Notice>
      )}
      {state && !state.ok && (
        <Notice kind="error">
          {state.error}
          {Object.keys(fe).length > 0 && <ul className="mt-1 list-disc pl-4">{Object.entries(fe).map(([k, v]) => { const m = k.match(/^lines\.(\d+)/); return <li key={k}>{m ? `${Number(m[1]) + 1}. sor: ` : ""}{v}</li>; })}</ul>}
        </Notice>
      )}
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        <div className="relative overflow-x-auto rounded-[var(--radius-lg)] border border-line bg-white/80">
          <table className="w-full min-w-[480px] text-sm">
            <caption className="sr-only">Gyorsrendelés sorai</caption>
            <thead className="border-b border-line bg-paper-2/60 text-left text-xs tracking-wide text-muted uppercase">
              <tr><th scope="col" className="w-10 px-3 py-2.5 font-medium">#</th><th scope="col" className="px-3 py-2.5 font-medium">Cikkszám</th><th scope="col" className="w-36 px-3 py-2.5 font-medium">Mennyiség</th><th scope="col" className="w-12 px-3 py-2.5"><span className="sr-only">Művelet</span></th></tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={r.key} className="border-b border-line/70 last:border-0">
                  <td className="px-3 py-2 text-muted tabular">{i + 1}</td>
                  <td className="px-3 py-2">
                    <label htmlFor={`sku-${r.key}`} className="sr-only">{i + 1}. sor cikkszám</label>
                    <Input id={`sku-${r.key}`} name="sku" list="sku-javaslatok" value={r.sku} onChange={(e) => update(r.key, { sku: e.target.value.toUpperCase() })} placeholder="pl. VRL-SLIM-2780-TN-FK" autoComplete="off" className="h-10 font-mono text-sm" aria-invalid={!!fe[`lines.${i}.sku`]} />
                  </td>
                  <td className="px-3 py-2">
                    <label htmlFor={`qty-${r.key}`} className="sr-only">{i + 1}. sor mennyiség</label>
                    <Input id={`qty-${r.key}`} name="quantity" inputMode="numeric" value={r.quantity} onChange={(e) => update(r.key, { quantity: e.target.value.replace(/\D/g, "") })} className="h-10 tabular" aria-invalid={!!fe[`lines.${i}.quantity`]} />
                  </td>
                  <td className="px-3 py-2"><button type="button" onClick={() => setRows((rs) => (rs.length > 1 ? rs.filter((x) => x.key !== r.key) : [empty()]))} className="flex size-9 items-center justify-center rounded-full text-muted hover:bg-rust-light hover:text-rust" aria-label={`${i + 1}. sor törlése`}><Trash2 className="size-4" /></button></td>
                </tr>
              ))}
            </tbody>
          </table>
          <datalist id="sku-javaslatok">{skus.map((s) => <option key={s.sku} value={s.sku}>{s.label}</option>)}</datalist>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="ghost" size="sm" onClick={() => setRows((rs) => (rs.length < 100 ? [...rs, empty()] : rs))}><Plus className="size-4" aria-hidden />Sor hozzáadása</Button>
          <Button type="button" variant="ghost" size="sm" onClick={() => setShowPaste((s) => !s)} aria-expanded={showPaste} aria-controls="paste-box"><ClipboardPaste className="size-4" aria-hidden />Beillesztés Excelből</Button>
          <span className="flex-1" />
          <Button type="submit" disabled={pending}>{pending ? "Kosárba helyezés…" : "Tételek kosárba"}</Button>
        </div>
      </form>
      {showPaste && (
        <div id="paste-box" className="space-y-3 rounded-[var(--radius-lg)] border border-dashed border-stone bg-white/60 p-4">
          <Field label="Sorok beillesztése" htmlFor="paste" hint="Soronként: cikkszám és mennyiség (tabulátorral, pontosvesszővel vagy szóközzel elválasztva).">
            <Textarea id="paste" value={paste} onChange={(e) => setPaste(e.target.value)} rows={5} className="font-mono text-sm" placeholder={"VRL-SLIM-2780-TN-FK\t20\nVRL-ACC-RAG-01\t6"} />
          </Field>
          <Button type="button" size="sm" variant="secondary" onClick={() => { const parsed = parsePaste(paste); if (parsed.length) { setRows(parsed.slice(0, 100)); setPaste(""); setShowPaste(false); } }}>Sorok átvétele</Button>
        </div>
      )}
      <p className="text-xs text-muted">A cikkszámokat a <Link className="link" href="/partner/arlista">partneri árlistában</Link> találja. A kosárban a partneri ár és a készlet-/átfutási információ is látszik, a rendelést a pénztárban véglegesíti.</p>
    </div>
  );
}
