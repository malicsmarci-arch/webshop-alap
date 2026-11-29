import Link from "next/link";
import { requireAdmin } from "@/server/admin-auth";
import { logoutAction } from "../actions";

/**
 * FIGYELEM: a layout ellenőrzése önmagában NEM véd. A Next.js részleges renderelésnél kihagyhatja a layoutot,
 * ezért minden admin `page.tsx` és szerverakció maga is meghívja a `requireAdmin()`-t.
 * Új admin oldal felvételekor ez kötelező (tests/e2e/security.spec.ts ellenőrzi).
 */
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requireAdmin();
  return (
    <>
      <header className="bg-yew text-white">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-5">
          <Link href="/admin" className="font-display text-xl">Ajánlatkérések</Link>
          <div className="flex items-center gap-5 text-[0.9375rem]">
            <Link href="/" className="underline-offset-4 hover:underline">Weboldal</Link>
            <form action={logoutAction}>
              <button type="submit" className="underline-offset-4 hover:underline">Kilépés</button>
            </form>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-5 py-8">{children}</main>
    </>
  );
}
