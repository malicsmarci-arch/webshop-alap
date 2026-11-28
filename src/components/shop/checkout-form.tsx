"use client";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { focusFirstError } from "@/components/forms/use-form-action";
import { Lock } from "lucide-react";
import { placeOrderAction, shippingPreviewAction } from "@/app/actions/cart";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, Input, Textarea } from "@/components/ui/form";
import { Notice } from "@/components/ui/notice";
import { Badge } from "@/components/ui/badge";
import { track } from "@/components/analytics/track";
import { formatHuf } from "@/lib/format";
import { cn } from "@/lib/cn";
import type { ShippingOption } from "@/domain/shipping/shipping";

interface Prefill { email?: string; name?: string; phone?: string; company?: string; taxNumber?: string; postalCode?: string; city?: string; street?: string }

export function CheckoutForm({ prefill, itemsGross, itemsNet, b2b, freeShipping, partnerTerms }: { prefill: Prefill; itemsGross: number; itemsNet: number; b2b: boolean; freeShipping: boolean; partnerTerms: number }) {
  const [f, setF] = useState({
    email: prefill.email ?? "", phone: prefill.phone ?? "", name: prefill.name ?? "", company: prefill.company ?? "", taxNumber: prefill.taxNumber ?? "",
    postalCode: prefill.postalCode ?? "", city: prefill.city ?? "", street: prefill.street ?? "",
    shippingSame: true, sName: "", sPostalCode: "", sCity: "", sStreet: "", note: "", acceptTerms: false,
  });
  const [method, setMethod] = useState<string>("");
  const [payment, setPayment] = useState<"mock_card" | "bank_transfer" | "cash_on_pickup">("mock_card");
  const [options, setOptions] = useState<ShippingOption[]>([]);
  const [loadingShip, startShip] = useTransition();
  const [submitting, startSubmit] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const formRef = useRef<HTMLFormElement>(null);
  const set = (k: keyof typeof f, v: string | boolean) => setF((s) => ({ ...s, [k]: v }));
  const shipPc = f.shippingSame ? f.postalCode : f.sPostalCode;

  useEffect(() => { track("begin_checkout", { value: itemsGross, currency: "HUF" }); }, [itemsGross]);
  useEffect(() => {
    const pc = /^[1-9]\d{3}$/.test(shipPc) ? shipPc : "";
    startShip(async () => {
      const r = await shippingPreviewAction(pc);
      if (r.ok) {
        setOptions(r.data.options);
        setMethod((m) => (r.data.options.some((o) => o.code === m && o.available) ? m : r.data.options.find((o) => o.available)?.code ?? ""));
      }
    });
  }, [shipPc]);

  const selected = options.find((o) => o.code === method);
  useEffect(() => {
    if (selected?.kind !== "PICKUP" && payment === "cash_on_pickup") setPayment("mock_card");
  }, [selected, payment]);
  const shipNet = selected ? (freeShipping && selected.priceNet !== null ? 0 : selected.priceNet) : null;
  const total = useMemo(() => (selected && shipNet !== null && !selected.requiresQuote ? itemsGross + shipNet + Math.round(shipNet * 0.27) : null), [selected, shipNet, itemsGross]);

  const submit = () => {
    setError(null);
    setFieldErrors({});
    const payload = {
      email: f.email, phone: f.phone,
      billing: { name: f.name, company: f.company, postalCode: f.postalCode, city: f.city, street: f.street },
      shippingSame: f.shippingSame,
      shipping: f.shippingSame ? undefined : { name: f.sName || f.name, postalCode: f.sPostalCode, city: f.sCity, street: f.sStreet },
      taxNumber: f.taxNumber, shippingMethodCode: method, paymentMethod: payment, note: f.note, acceptTerms: f.acceptTerms,
    };
    startSubmit(async () => {
      const r = await placeOrderAction(payload);
      if (r && !r.ok) {
        setError(r.error);
        setFieldErrors(r.fieldErrors ?? {});
        requestAnimationFrame(() => focusFirstError(formRef.current));
      }
    });
  };
  const fe = (k: string) => fieldErrors[k];

  return (
    <form ref={formRef} onSubmit={(e) => { e.preventDefault(); submit(); }} className="space-y-8" noValidate>
      {error && <Notice kind="error" title="A rendelés nem adható le">{error}</Notice>}

      <section className="space-y-4" aria-labelledby="h-kapcsolat">
        <h2 id="h-kapcsolat" className="text-xl">1. Kapcsolat</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="E-mail cím" htmlFor="email" required error={fe("email")}><Input id="email" type="email" autoComplete="email" value={f.email} onChange={(e) => set("email", e.target.value)} aria-invalid={!!fe("email")} /></Field>
          <Field label="Telefonszám" htmlFor="phone" required error={fe("phone")} hint="A kiszállítás egyeztetéséhez."><Input id="phone" type="tel" autoComplete="tel" value={f.phone} onChange={(e) => set("phone", e.target.value)} aria-invalid={!!fe("phone")} /></Field>
        </div>
      </section>

      <section className="space-y-4" aria-labelledby="h-szamlazas">
        <h2 id="h-szamlazas" className="text-xl">2. Számlázási adatok</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Név" htmlFor="name" required error={fe("billing.name")}><Input id="name" autoComplete="name" value={f.name} onChange={(e) => set("name", e.target.value)} /></Field>
          <Field label="Cégnév (opcionális)" htmlFor="company"><Input id="company" autoComplete="organization" value={f.company} onChange={(e) => set("company", e.target.value)} /></Field>
          <Field label="Irányítószám" htmlFor="postalCode" required error={fe("billing.postalCode")}><Input id="postalCode" inputMode="numeric" maxLength={4} autoComplete="postal-code" value={f.postalCode} onChange={(e) => set("postalCode", e.target.value.replace(/\D/g, ""))} /></Field>
          <Field label="Település" htmlFor="city" required error={fe("billing.city")}><Input id="city" autoComplete="address-level2" value={f.city} onChange={(e) => set("city", e.target.value)} /></Field>
          <Field label="Utca, házszám" htmlFor="street" required error={fe("billing.street")} className="sm:col-span-2"><Input id="street" autoComplete="street-address" value={f.street} onChange={(e) => set("street", e.target.value)} /></Field>
          <Field label={b2b ? "Adószám" : "Adószám (cégként vásárolva)"} htmlFor="taxNumber" hint="Formátum: 12345678-1-12"><Input id="taxNumber" value={f.taxNumber} onChange={(e) => set("taxNumber", e.target.value)} /></Field>
        </div>
        <Checkbox checked={f.shippingSame} onChange={(e) => set("shippingSame", e.target.checked)} label="A szállítási cím megegyezik a számlázási címmel" />
        {!f.shippingSame && (
          <div className="grid gap-4 rounded-[var(--radius-lg)] border border-line bg-white/50 p-4 sm:grid-cols-2">
            <Field label="Átvevő neve" htmlFor="sName"><Input id="sName" value={f.sName} onChange={(e) => set("sName", e.target.value)} /></Field>
            <Field label="Irányítószám" htmlFor="sPostalCode" required error={fe("shipping.postalCode")}><Input id="sPostalCode" inputMode="numeric" maxLength={4} value={f.sPostalCode} onChange={(e) => set("sPostalCode", e.target.value.replace(/\D/g, ""))} /></Field>
            <Field label="Település" htmlFor="sCity" required error={fe("shipping.city")}><Input id="sCity" value={f.sCity} onChange={(e) => set("sCity", e.target.value)} /></Field>
            <Field label="Utca, házszám" htmlFor="sStreet" required error={fe("shipping.street")}><Input id="sStreet" value={f.sStreet} onChange={(e) => set("sStreet", e.target.value)} /></Field>
          </div>
        )}
      </section>

      <section className="space-y-3" aria-labelledby="h-szallitas">
        <h2 id="h-szallitas" className="text-xl">3. Szállítás</h2>
        {!/^[1-9]\d{3}$/.test(shipPc) && <p className="text-sm text-muted">Adja meg az irányítószámot a szállítási módok megjelenítéséhez.</p>}
        <div className={cn("space-y-2", loadingShip && "opacity-60")} role="radiogroup" aria-label="Szállítási mód">
          {options.map((o) => (
            <label key={o.code} className={cn("flex cursor-pointer gap-3 rounded-[var(--radius-md)] border p-3.5 text-sm", !o.available && "cursor-not-allowed opacity-55", method === o.code ? "border-ink bg-white" : "border-stone")}>
              <input type="radio" name="shippingMethod" value={o.code} checked={method === o.code} disabled={!o.available} onChange={() => setMethod(o.code)} className="mt-1 accent-[var(--color-oak-dark)]" />
              <span className="flex-1">
                <span className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium">{o.name}</span>
                  <span className="tabular">{!o.available ? "nem elérhető" : o.requiresQuote ? <Badge tone="warning">Egyedi fuvardíj</Badge> : o.priceNet === 0 || (freeShipping && o.priceNet !== null) ? "Ingyenes" : formatHuf(o.priceNet! + Math.round(o.priceNet! * 0.27))}</span>
                </span>
                {o.description && <span className="block text-muted">{o.description}</span>}
                {o.available && o.leadTimeText && <span className="block text-xs text-muted">Átfutás: {o.leadTimeText}</span>}
                {(o.reason && (o.requiresQuote || !o.available)) && <span className={cn("block text-xs", o.available ? "text-amber" : "text-rust")}>{o.reason}</span>}
                {o.isDemoRate && <span className="block text-xs text-amber">DEMÓ tarifa – nem valós ár</span>}
              </span>
            </label>
          ))}
        </div>
        {selected?.requiresQuote && <Notice kind="info">A rendelést rögzítjük, majd munkatársunk egyedi fuvardíjat ad. <strong>Fizetni csak a végösszeg ismeretében kell.</strong></Notice>}
      </section>

      <section className="space-y-3" aria-labelledby="h-fizetes">
        <h2 id="h-fizetes" className="text-xl">4. Fizetés</h2>
        <div className="space-y-2" role="radiogroup" aria-label="Fizetési mód">
          {[
            { v: "mock_card" as const, t: "Bankkártya – TESZT fizetés", d: "Szimulált fizetési oldal; valódi terhelés nem történik.", show: true },
            { v: "bank_transfer" as const, t: "Átutalás", d: partnerTerms > 0 ? `Partneri fizetési határidő: ${partnerTerms} nap.` : "Egyedi fuvardíjas rendelésnél választható.", show: partnerTerms > 0 || !!selected?.requiresQuote },
            { v: "cash_on_pickup" as const, t: "Fizetés átvételkor (üzletben)", d: "Csak személyes átvételnél.", show: selected?.kind === "PICKUP" },
          ].filter((p) => p.show).map((p) => (
            <label key={p.v} className={cn("flex cursor-pointer gap-3 rounded-[var(--radius-md)] border p-3.5 text-sm", payment === p.v ? "border-ink bg-white" : "border-stone")}>
              <input type="radio" name="payment" checked={payment === p.v} onChange={() => setPayment(p.v)} className="mt-1 accent-[var(--color-oak-dark)]" />
              <span><span className="font-medium">{p.t}</span><span className="block text-muted">{p.d}</span></span>
            </label>
          ))}
        </div>
      </section>

      <section className="space-y-4">
        <Field label="Megjegyzés a rendeléshez" htmlFor="note"><Textarea id="note" value={f.note} onChange={(e) => set("note", e.target.value)} maxLength={1000} /></Field>
        <Checkbox checked={f.acceptTerms} onChange={(e) => set("acceptTerms", e.target.checked)} label={<>Elfogadom az <Link className="link" href="/info/aszf" target="_blank">ÁSZF</Link>-et és az <Link className="link" href="/info/adatkezelesi-tajekoztato" target="_blank">adatkezelési tájékoztatót</Link>. Tudomásul veszem, hogy a méretre szabott termékekre eltérő elállási szabályok vonatkozhatnak.</>} />
        {fe("acceptTerms") && <p className="text-xs text-rust" role="alert">{fe("acceptTerms")}</p>}
      </section>

      <div className="rounded-[var(--radius-xl)] border border-line bg-white/80 p-5">
        <div className="flex items-baseline justify-between">
          <span className="font-medium">Fizetendő (bruttó)</span>
          <span className="text-2xl tabular" data-testid="checkout-total">{total === null ? `${formatHuf(itemsGross)} + szállítás` : formatHuf(total)}</span>
        </div>
        {b2b && <p className="mt-1 text-xs text-muted">Termékek nettó: {formatHuf(itemsNet)}</p>}
        <Button type="submit" size="lg" className="mt-4 h-auto min-h-13 w-full py-3 text-center whitespace-normal" disabled={submitting || !method} data-testid="place-order">
          <Lock className="size-4" aria-hidden /> {submitting ? "Feldolgozás…" : selected?.requiresQuote ? "Rendelés rögzítése (fuvardíj-ajánlatra)" : "Megrendelés – fizetési kötelezettséggel"}
        </Button>
        <p className="mt-2 text-center text-xs text-muted">Fejlesztői környezet: a rendelés TESZT rendelésként kerül rögzítésre.</p>
      </div>
    </form>
  );
}
