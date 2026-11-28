"use client";
import { Printer } from "lucide-react";
import { Button } from "@/components/ui/button";

export function PrintButton({ label = "Nyomtatás" }: { label?: string }) {
  return (
    <Button type="button" variant="outline" size="sm" onClick={() => window.print()} className="no-print">
      <Printer className="size-4" aria-hidden /> {label}
    </Button>
  );
}
