import type { Metadata } from "next";
import Link from "next/link";
import { CheckCircle2 } from "lucide-react";
import { Breadcrumbs } from "@/components/ui/misc";
import { Notice } from "@/components/ui/notice";
import { ButtonLink } from "@/components/ui/button";
import { PartnerRegistrationForm } from "@/components/partner/registration-form";
import { getCurrentUser } from "@/server/auth/session";
import { DivisionTag } from "@/components/brand/logo";

export const metadata: Metadata = { title: "Partneri regisztráció", description: "B2B partneri fiók igénylése cégadatokkal – jóváhagyás után partneri árak és gyorsrendelés.", alternates: { canonical: "/partnereknek/regisztracio" } };

export default async function PartnerRegistrationPage() {
  const user = await getCurrentUser();
  return (
    <div className="container-page py-8 md:py-12">
      <Breadcrumbs items={[{ label: "Kezdőlap", href: "/" }, { label: "Partnereknek", href: "/partnereknek" }, { label: "Regisztráció" }]} />
      <div className="mt-6 grid gap-10 lg:grid-cols-[1fr_1.5fr]">
        <div className="space-y-4">
          <DivisionTag division="pro" className="text-muted" />
          <h1 className="text-4xl leading-tight md:text-5xl">Partneri regisztráció</h1>
          <p className="text-muted">A regisztráció ingyenes. Jóváhagyás után a partneri árakat látja, és elérhetővé válik a partneri portál.</p>
          <ul className="space-y-2 text-sm text-graphite">
            {["Cégadatok ellenőrzése 1–2 munkanapon belül", "Addig lakossági árakon rendelhet", "Jóváhagyásról e-mailben értesítjük"].map((t) => <li key={t} className="flex gap-2"><CheckCircle2 className="mt-0.5 size-4 shrink-0 text-moss" aria-hidden />{t}</li>)}
          </ul>
          <p className="text-sm text-muted">Már van fiókja? <Link className="link" href="/belepes?next=/partner">Belépés</Link></p>
        </div>
        <div className="rounded-[var(--radius-xl)] border border-line bg-white/80 p-6 md:p-8">
          {user ? (
            <div className="space-y-4">
              <Notice kind="info" title="Már be van jelentkezve">
                {user.kind === "PARTNER" ? "Partneri fiókja állapotát a partneri portálon látja." : "Partneri fiókot új e-mail címmel, kijelentkezve regisztrálhat. Ha a cégéhez már tartozik partneri fiók, kérje az adminisztrátort, hogy vegye fel ügyintézőként."}
              </Notice>
              <ButtonLink href={user.kind === "PARTNER" ? "/partner" : "/fiokom"}>{user.kind === "PARTNER" ? "Partneri portál" : "Fiókom"}</ButtonLink>
            </div>
          ) : (
            <PartnerRegistrationForm />
          )}
        </div>
      </div>
    </div>
  );
}
