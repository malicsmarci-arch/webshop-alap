"use client";
import { useState } from "react";
import { Input } from "@/components/ui/form";
import { formatHuf } from "@/lib/format";
import { gross, netForGross } from "@/domain/pricing/pricing";

/**
 * Nettó ár mező élő bruttó-kijelzéssel és „bruttó célár” segéddel (pl. 19 990 Ft).
 * A mentett érték továbbra is a nettó (`priceNet`) – az ár csak a felhasználó
 * kifejezett beírására változik.
 */
export function NetGrossPriceInput({ id, defaultNet, readOnly, vatRate = 27 }: { id: string; defaultNet?: number; readOnly?: boolean; vatRate?: number }) {
  const [net, setNet] = useState<string>(defaultNet !== undefined ? String(defaultNet) : "");
  const [target, setTarget] = useState("");
  const n = Number(net);
  const t = Number(target.replace(/\s/g, ""));
  const suggestion = target && Number.isFinite(t) && t > 0 ? netForGross(Math.round(t), vatRate) : null;
  return (
    <div className="space-y-1.5">
      <Input id={id} name="priceNet" type="number" min={0} value={net} onChange={(e) => setNet(e.target.value)} readOnly={readOnly} aria-readonly={readOnly} className="h-10" aria-describedby={`${id}-gross`} />
      <p id={`${id}-gross`} className="text-xs text-muted tabular">{net !== "" && Number.isFinite(n) ? <>Bruttó ({vatRate}% ÁFA): <strong className="text-ink">{formatHuf(gross(n, vatRate))}</strong></> : "Adja meg a nettó árat."}</p>
      {!readOnly && (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <label htmlFor={`${id}-target`} className="text-muted">Bruttó célár:</label>
          <input id={`${id}-target`} inputMode="numeric" placeholder="pl. 19990" value={target} onChange={(e) => setTarget(e.target.value)} className="h-8 w-24 rounded-md border border-stone bg-white px-2 tabular" />
          {suggestion && (
            <button type="button" className="rounded-full border border-stone px-2.5 py-1 hover:border-ink" onClick={() => setNet(String(suggestion.net))}>
              Nettó beállítása: {formatHuf(suggestion.net)}{suggestion.exact ? "" : ` (bruttó ${formatHuf(suggestion.gross)} – a pontos célár kerekítés miatt nem érhető el)`}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
