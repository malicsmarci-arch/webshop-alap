/**
 * A Cloudflare hivatalos edge IP-tartományai (https://www.cloudflare.com/ips-v4/ és /ips-v6/,
 * lekérve 2026-11-22). A `cf-connecting-ip` fejlécet csak akkor fogadjuk el, ha a kérést
 * ténylegesen egy Cloudflare-edge továbbította – különben a Cloudflare megkerülésével
 * (közvetlenül a Railway-hez csatlakozva) a fejléc hamisítható lenne.
 * A lista ritkán változik; változáskor itt kell frissíteni (a unit teszt a formátumot ellenőrzi).
 */
export const CLOUDFLARE_IPV4 = [
  "173.245.48.0/20",
  "103.21.244.0/22",
  "103.22.200.0/22",
  "103.31.4.0/22",
  "141.101.64.0/18",
  "108.162.192.0/18",
  "190.93.240.0/20",
  "188.114.96.0/20",
  "197.234.240.0/22",
  "198.41.128.0/17",
  "162.158.0.0/15",
  "104.16.0.0/13",
  "104.24.0.0/14",
  "172.64.0.0/13",
  "131.0.72.0/22",
] as const;

export const CLOUDFLARE_IPV6 = ["2400:cb00::/32", "2606:4700::/32", "2803:f800::/32", "2405:b500::/32", "2405:8100::/32", "2a06:98c0::/29", "2c0f:f248::/32"] as const;

function ipv4ToBigInt(ip: string): bigint | null {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(ip);
  if (!m) return null;
  const parts = m.slice(1).map(Number);
  if (parts.some((p) => p > 255)) return null;
  return parts.reduce((acc, p) => (acc << 8n) | BigInt(p), 0n);
}

function ipv6ToBigInt(ip: string): bigint | null {
  if (!/^[0-9a-f:]+$/i.test(ip) || !ip.includes(":")) return null;
  const halves = ip.split("::");
  if (halves.length > 2) return null;
  const head = halves[0] ? halves[0].split(":") : [];
  const tail = halves.length === 2 && halves[1] ? halves[1].split(":") : [];
  const missing = 8 - head.length - tail.length;
  if (halves.length === 1 ? missing !== 0 : missing < 1) return null;
  const groups = [...head, ...Array(halves.length === 2 ? missing : 0).fill("0"), ...tail];
  if (groups.length !== 8 || groups.some((g) => !/^[0-9a-f]{1,4}$/i.test(g))) return null;
  return groups.reduce((acc, g) => (acc << 16n) | BigInt(parseInt(g, 16)), 0n);
}

function inCidr(ip: bigint, cidr: string, bits: 32 | 128, parse: (s: string) => bigint | null): boolean {
  const [net, lenStr] = cidr.split("/");
  const base = parse(net);
  const len = BigInt(Number(lenStr));
  if (base === null) return false;
  const shift = BigInt(bits) - len;
  return ip >> shift === base >> shift;
}

/** Igaz, ha a cím a Cloudflare edge-tartományaiba esik (IPv4, IPv6 és IPv4-mapped IPv6). */
export function isCloudflareIp(raw: string): boolean {
  const ip = raw.trim().replace(/^\[|\]$/g, "").replace(/^::ffff:(?=\d+\.)/i, "");
  const v4 = ipv4ToBigInt(ip);
  if (v4 !== null) return CLOUDFLARE_IPV4.some((c) => inCidr(v4, c, 32, ipv4ToBigInt));
  const v6 = ipv6ToBigInt(ip);
  if (v6 !== null) return CLOUDFLARE_IPV6.some((c) => inCidr(v6, c, 128, ipv6ToBigInt));
  return false;
}
