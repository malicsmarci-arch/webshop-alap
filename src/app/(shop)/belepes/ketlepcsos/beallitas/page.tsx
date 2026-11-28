import type { Metadata } from "next";
import { redirect } from "next/navigation";
import QRCode from "qrcode";
import { getCurrentUser, getSessionContext } from "@/server/auth/session";
import { pendingEnrollment } from "@/server/auth/mfa";
import { MfaEnrollForm } from "@/components/forms/mfa-forms";

export const metadata: Metadata = { title: "Kétlépcsős belépés beállítása", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function MfaSetupPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  const user = await getCurrentUser();
  const ctx = await getSessionContext();
  if (!user || !ctx) redirect(`/belepes?next=${encodeURIComponent(next ?? "/admin")}`);
  if (user.kind !== "STAFF") redirect("/");
  // Bekapcsolt, de ebben a munkamenetben még nem igazolt → belépési kódot kérünk.
  // Bekapcsolt ÉS igazolt (pl. közvetlenül a megerősítés után, amikor a Next.js újrarendereli az oldalt):
  // NEM irányítunk tovább, különben az egyszer megjelenő helyreállító kódok eltűnnének a képernyőről.
  if (ctx.mfa.enabled && !ctx.mfa.verified) redirect(`/belepes/ketlepcsos?next=${encodeURIComponent(next ?? "/admin")}`);
  const pending = ctx.mfa.enabled ? null : await pendingEnrollment(user.id);
  const qr = pending ? await QRCode.toString(pending.uri, { type: "svg", errorCorrectionLevel: "M", margin: 1, width: 220 }) : null;
  const grouped = pending?.secret.match(/.{1,4}/g)!.join(" ");
  return (
    <div className="container-page grid max-w-5xl gap-10 py-14 md:grid-cols-2">
      <div className="space-y-4">
        <p className="eyebrow">Munkatársi belépés</p>
        <h1 className="text-4xl">Kétlépcsős belépés beállítása</h1>
        <p className="text-muted">Az admin felülethez a jelszó mellett egy telefonos hitelesítő alkalmazás kódja is kell. Ez a beállítás egyszer szükséges.</p>
        <ol className="list-decimal space-y-2 pl-5 text-sm">
          <li>Telepítsen egy hitelesítő alkalmazást (pl. Google Authenticator, Microsoft Authenticator, 1Password).</li>
          <li>Olvassa be a QR-kódot, vagy adja meg kézzel a kulcsot.</li>
          <li>Írja be az alkalmazásban megjelenő 6 jegyű kódot.</li>
        </ol>
      </div>
      <div className="space-y-6 rounded-[var(--radius-xl)] border border-line bg-white/80 p-6 md:p-8">
        {pending && qr && (
          <>
            <div className="mx-auto w-fit rounded-[var(--radius-md)] bg-white p-2" role="img" aria-label="QR-kód a hitelesítő alkalmazáshoz" dangerouslySetInnerHTML={{ __html: qr }} />
            <div className="space-y-1 text-sm">
              <p className="text-muted">Kézi kulcs ({user.email}):</p>
              <p className="break-all font-mono text-base" data-testid="mfa-secret">{grouped}</p>
              <p><a className="link" href={pending.uri}>Megnyitás a telefon hitelesítő alkalmazásában</a></p>
            </div>
          </>
        )}
        <MfaEnrollForm next={next} alreadyEnabled={ctx.mfa.enabled} />
      </div>
    </div>
  );
}
