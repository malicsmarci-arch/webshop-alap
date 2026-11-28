import type { Metadata } from "next";
import { RegisterForm } from "@/components/forms/auth-forms";

export const metadata: Metadata = { title: "Regisztráció", robots: { index: false } };

export default function RegisterPage() {
  return (
    <div className="container-page max-w-lg py-14">
      <p className="eyebrow">Fiók</p>
      <h1 className="mt-2 mb-6 text-4xl">Regisztráció</h1>
      <div className="rounded-[var(--radius-xl)] border border-line bg-white/80 p-6 md:p-8"><RegisterForm /></div>
      <p className="mt-4 text-sm text-muted">Vendégként is vásárolhat – fiók nélkül is.</p>
    </div>
  );
}
