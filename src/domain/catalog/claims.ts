/**
 * Marketingszöveg-ellenőrzés: kockázatos, igazolás nélküli egészségügyi / biztonsági / tanúsítványhoz
 * kötött állítások kiszűrése (a fogyasztóvédelmi szabályok szerint minden állítást alá kell tudni
 * támasztani; kozmetikumnál pl. az EU 655/2013, élelmiszernél az 1924/2006 rendelet is szigorít).
 * A lista szándékosan szűk és óvatos; a saját termékkörhöz igazítandó, bővítése jogi egyeztetéssel.
 *
 * Tiszta függvény, unit teszttel. A tartalomkezelő mentéskor blokkol, ha találat van –
 * kivétel csak `claims:verify` joggal, magyarázó szakmai szövegnél, naplózva.
 */
const RISKY_PATTERNS: Array<{ re: RegExp; hint: string }> = [
  { re: /\ballergiamentes|\bnem okoz allergi|\ballergiát nem okoz/i, hint: "„allergiamentes” – csak vizsgálattal vagy tanúsítvánnyal igazolható" },
  { re: /\bgyógyít|\bgyógyhatás|\bkezeli a\b|\bgombaellenes|\bfertőtlenít/i, hint: "gyógyhatás / fertőtlenítés – igazolás (pl. gyógyászati / biocid engedély) nélkül nem állítható" },
  { re: /\b100\s?%-?(?:ban|os)?\s+biztonságos|\bteljesen veszélytelen|\bsemmilyen kockázat/i, hint: "abszolút biztonsági állítás" },
  { re: /\borvosilag (?:igazolt|bizonyított)|\bklinikailag (?:igazolt|bizonyított)|\bdermatológusok? (?:által )?(?:igazolt|ajánl)/i, hint: "orvosi / klinikai igazolás – vizsgálati dokumentum kell" },
  { re: /\bvegán\b|\bkegyetlenségmentes|\bcruelty[- ]free/i, hint: "vegán / kegyetlenségmentes – tanúsítvány vagy gyártói nyilatkozat kell" },
];

/** A szövegben talált, igazolásra szoruló állítások rövid leírása (üres = rendben). */
export function findUnverifiedMarketingClaims(text: string): string[] {
  const hits: string[] = [];
  for (const p of RISKY_PATTERNS) if (p.re.test(text)) hits.push(p.hint);
  return hits;
}
