import { twMerge } from "tailwind-merge";

/**
 * Osztálynevek összefűzése ütközésfeloldással: a később megadott Tailwind-osztály
 * felülírja az alapértelmezettet (pl. Badge `inline-flex` + `hidden sm:inline-flex`).
 */
export function cn(...parts: Array<string | false | null | undefined>): string {
  return twMerge(parts.filter(Boolean).join(" "));
}
