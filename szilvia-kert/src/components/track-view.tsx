"use client";
import { useEffect } from "react";
import { track, type TrackEvent } from "@/lib/track";

/** Oldalmegtekintés jellegű esemény rögzítése (pl. szolgáltatásoldal megnyitása). */
export function TrackView({ name, detail }: { name: TrackEvent; detail?: string }) {
  useEffect(() => {
    track(name, detail);
  }, [name, detail]);
  return null;
}
