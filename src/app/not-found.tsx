import Link from "next/link";
import { Logo } from "@/components/brand/logo";

export default function NotFound() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-4 px-4 text-center">
      <Link href="/" aria-label="Kezdőlap" className="mb-8 text-ink"><Logo size="lg" /></Link>
      <p className="eyebrow">404</p>
      <h1 className="text-4xl">Ez az oldal nem található</h1>
      <p className="max-w-md text-muted">Lehet, hogy a link elavult, vagy az oldal már nem érhető el.</p>
      <div className="flex gap-4 text-sm"><Link className="link" href="/">Kezdőlap</Link><Link className="link" href="/termekek">Termékek</Link></div>
    </div>
  );
}
