"use client";
import { useTransition, useState } from "react";
import { simulatePaymentAction, retryPaymentAction } from "@/app/actions/payment";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";

export function MockPaymentButtons({ refId }: { refId: string }) {
  const [pending, start] = useTransition();
  const [err, setErr] = useState<string | null>(null);
  const go = (o: "SUCCEEDED" | "FAILED" | "CANCELLED") => start(async () => { const r = await simulatePaymentAction(refId, o); if (r && !r.ok) setErr(r.error); });
  return (
    <div className="space-y-3">
      {err && <Notice kind="error">{err}</Notice>}
      <Button className="w-full" size="lg" disabled={pending} onClick={() => go("SUCCEEDED")} data-testid="pay-success">Sikeres fizetés szimulálása</Button>
      <div className="grid grid-cols-2 gap-2">
        <Button variant="outline" disabled={pending} onClick={() => go("FAILED")} data-testid="pay-fail">Sikertelen fizetés</Button>
        <Button variant="ghost" disabled={pending} onClick={() => go("CANCELLED")}>Megszakítás</Button>
      </div>
    </div>
  );
}

export function RetryPayment({ number, token }: { number: string; token: string }) {
  const [pending, start] = useTransition();
  const [err, setErr] = useState<string | null>(null);
  return (
    <div className="space-y-2">
      {err && <Notice kind="error">{err}</Notice>}
      <Button disabled={pending} onClick={() => start(async () => { const r = await retryPaymentAction(number, token); if (r && !r.ok) setErr(r.error); })}>Fizetés (TESZT)</Button>
    </div>
  );
}
