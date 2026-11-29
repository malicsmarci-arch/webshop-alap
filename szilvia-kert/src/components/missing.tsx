/**
 * Hiányzó üzleti adat jelölése a jogi oldalakon. Szándékosan feltűnő: ezek az oldalak
 * a megjelölt adatok nélkül nem élesíthetők (lásd `pnpm content:check`).
 */
export function Missing({ what }: { what: string }) {
  return <mark className="rounded bg-primrose/60 px-1.5 py-0.5 font-medium text-ink">[kitöltendő: {what}]</mark>;
}
