"use client";
import { useEffect, useState, useTransition } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Heart } from "lucide-react";
import { favoriteState, toggleFavorite } from "@/app/actions/favorites";
import { cn } from "@/lib/cn";

/**
 * Kedvencekhez adás gomb termékoldalakra. Használat:
 *   <FavoriteButton productId={p.id} />                       – az állapotot maga kérdezi le
 *   <FavoriteButton productId={p.id} initialFavorite={true} /> – szerveren ismert állapottal
 * Bejelentkezés nélkül a belépő oldalra visz (visszatéréssel).
 */
export function FavoriteButton({ productId, initialFavorite, variant = "pill", className }: { productId: string; initialFavorite?: boolean; variant?: "pill" | "icon"; className?: string }) {
  const [fav, setFav] = useState<boolean>(initialFavorite ?? false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();
  const path = usePathname();

  useEffect(() => {
    if (initialFavorite !== undefined) return;
    let alive = true;
    favoriteState(productId).then((s) => alive && setFav(s.favorite)).catch(() => {});
    return () => { alive = false; };
  }, [productId, initialFavorite]);

  const onClick = () =>
    start(async () => {
      setError(null);
      const prev = fav;
      setFav(!prev); // optimista
      const r = await toggleFavorite(productId).catch(() => ({ ok: false as const, error: "Hiba történt." }));
      if (r.ok) {
        setFav(r.data.favorite);
        if (path.startsWith("/fiokom/kedvencek")) router.refresh();
      }
      else {
        setFav(prev);
        if (r.error === "login") router.push(`/belepes?next=${encodeURIComponent(path)}`);
        else setError(r.error);
      }
    });

  const label = fav ? "Eltávolítás a kedvencek közül" : "Hozzáadás a kedvencekhez";
  return (
    <span className={cn("inline-flex flex-col", className)}>
      <button
        type="button"
        onClick={onClick}
        disabled={pending}
        aria-pressed={fav}
        aria-label={variant === "icon" ? label : undefined}
        title={label}
        className={cn(
          "inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-60",
          variant === "icon" ? "size-10 rounded-full bg-white/90 shadow-[var(--shadow-soft)] hover:bg-white" : "h-11 rounded-full border border-ink/20 px-5 text-[0.95rem] hover:border-ink",
        )}
      >
        <Heart className={cn("size-[1.1rem]", fav ? "fill-rust text-rust" : "text-ink")} aria-hidden />
        {variant === "pill" && <span>{fav ? "Kedvenc" : "Kedvencekhez"}</span>}
      </button>
      {error && <span className="mt-1 text-xs text-rust" role="alert">{error}</span>}
    </span>
  );
}
