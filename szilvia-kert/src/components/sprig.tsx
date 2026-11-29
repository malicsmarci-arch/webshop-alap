/**
 * Vonalrajzos ág – az oldal egyetlen díszítő motívuma. Kódból rajzolt (nincs képfájl, nincs stockfotó):
 * egy ívelt szár mentén váltakozó levelek. A `seed` más-más ágat ad.
 */
function leaf(x: number, y: number, angle: number, len: number, width: number): string {
  const rad = (angle * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const p = (lx: number, ly: number) => `${(x + lx * cos - ly * sin).toFixed(1)},${(y + lx * sin + ly * cos).toFixed(1)}`;
  return `M${p(0, 0)} C${p(len * 0.25, -width)} ${p(len * 0.75, -width * 0.85)} ${p(len, 0)} C${p(len * 0.75, width * 0.85)} ${p(len * 0.25, width)} ${p(0, 0)}Z M${p(0, 0)} L${p(len * 0.82, 0)}`;
}

export function Sprig({ className, leaves = 9, seed = 1 }: { className?: string; leaves?: number; seed?: number }) {
  // szár: kvadratikus Bézier-görbe alulról felfelé
  const p0 = { x: 150, y: 590 };
  const p1 = { x: 90 + seed * 18, y: 320 };
  const p2 = { x: 210 - seed * 12, y: 30 };
  const at = (t: number) => ({
    x: (1 - t) ** 2 * p0.x + 2 * (1 - t) * t * p1.x + t ** 2 * p2.x,
    y: (1 - t) ** 2 * p0.y + 2 * (1 - t) * t * p1.y + t ** 2 * p2.y,
    a: (Math.atan2(2 * (1 - t) * (p1.y - p0.y) + 2 * t * (p2.y - p1.y), 2 * (1 - t) * (p1.x - p0.x) + 2 * t * (p2.x - p1.x)) * 180) / Math.PI,
  });
  const paths: string[] = [];
  for (let i = 0; i < leaves; i++) {
    const t = 0.14 + (i / (leaves - 1)) * 0.84;
    const pt = at(t);
    const side = i % 2 === 0 ? -1 : 1;
    const size = 118 - t * 62 + ((i * 7 * seed) % 11);
    paths.push(leaf(pt.x, pt.y, pt.a + side * (52 - t * 14), size, size * 0.27));
  }
  const tip = at(1);
  paths.push(leaf(tip.x, tip.y, tip.a, 58, 15));
  return (
    <svg viewBox="0 0 300 600" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden className={className}>
      <path d={`M${p0.x},${p0.y} Q${p1.x},${p1.y} ${p2.x},${p2.y}`} />
      {paths.map((d, i) => (
        <path key={i} d={d} />
      ))}
    </svg>
  );
}
