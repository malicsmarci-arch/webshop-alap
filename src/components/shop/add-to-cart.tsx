"use client";
import { useState, useTransition } from "react";
import Link from "next/link";
import { Minus, Plus, ShoppingBag, Check } from "lucide-react";
import { addToCartAction } from "@/app/actions/cart";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import { track } from "@/components/analytics/track";

export function QtyInput({ value, onChange, min = 1, max = 500, label = "Mennyiség" }: { value: number; onChange: (v: number) => void; min?: number; max?: number; label?: string }) {
  return (
    <div className="inline-flex h-11 items-center rounded-full border border-stone bg-white">
      <button type="button" aria-label="Csökkentés" className="flex size-11 items-center justify-center rounded-full hover:bg-ink/5 disabled:opacity-40" disabled={value <= min} onClick={() => onChange(Math.max(min, value - 1))}><Minus className="size-4" /></button>
      <input aria-label={label} inputMode="numeric" className="w-12 bg-transparent text-center tabular outline-none" value={value} onChange={(e) => { const n = parseInt(e.target.value.replace(/\D/g, ""), 10); onChange(Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : min); }} />
      <button type="button" aria-label="Növelés" className="flex size-11 items-center justify-center rounded-full hover:bg-ink/5 disabled:opacity-40" disabled={value >= max} onClick={() => onChange(Math.min(max, value + 1))}><Plus className="size-4" /></button>
    </div>
  );
}

export function AddToCart({ variantId, disabled, disabledReason, unitLabel = "db" }: { variantId: string; disabled?: boolean; disabledReason?: string; unitLabel?: string }) {
  const [qty, setQty] = useState(1);
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <QtyInput value={qty} onChange={setQty} label={`Mennyiség (${unitLabel})`} />
        <Button
          size="lg"
          className="flex-1"
          disabled={disabled || pending}
          data-testid="add-to-cart"
          onClick={() =>
            start(async () => {
              const r = await addToCartAction({ variantId, quantity: qty });
              if (r.ok) track("add_to_cart", { variantId, quantity: qty });
              setMsg(r.ok ? { ok: true, text: "Kosárba téve." } : { ok: false, text: r.error });
            })
          }
        >
          {pending ? "Hozzáadás…" : msg?.ok ? <><Check className="size-4" /> Kosárban</> : <><ShoppingBag className="size-4" /> Kosárba</>}
        </Button>
      </div>
      {disabled && disabledReason && <p className="text-sm text-amber">{disabledReason}</p>}
      {msg && (msg.ok ? <Notice kind="success">{msg.text} <Link href="/kosar">Tovább a kosárhoz</Link></Notice> : <Notice kind="error">{msg.text}</Notice>)}
    </div>
  );
}
