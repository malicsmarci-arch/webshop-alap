"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { GitCompare } from "lucide-react";
import { storageKey } from "@/config/brand";

const KEY = storageKey("compare");
export function readCompare(): string[] {
  try { return JSON.parse(localStorage.getItem(KEY) ?? "[]") as string[]; } catch { return []; }
}

export function CompareButton({ slug }: { slug: string }) {
  const [list, setList] = useState<string[]>([]);
  useEffect(() => setList(readCompare()), []);
  const has = list.includes(slug);
  const toggle = () => {
    const next = has ? list.filter((s) => s !== slug) : [...list, slug].slice(-4);
    try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* */ }
    setList(next);
  };
  return (
    <div className="flex items-center gap-3 text-sm">
      <button type="button" onClick={toggle} aria-pressed={has} className="inline-flex items-center gap-1.5 text-graphite hover:text-ink">
        <GitCompare className="size-4" aria-hidden /> {has ? "Összehasonlításban" : "Összehasonlítás"}
      </button>
      {list.length > 1 && <Link className="link" href={`/osszehasonlitas?t=${list.join(",")}`}>Megnyitás ({list.length})</Link>}
    </div>
  );
}
