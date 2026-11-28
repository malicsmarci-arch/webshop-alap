"use client";
import { useEffect } from "react";
import { track, type ClientEvent } from "./track";

export function TrackOnMount({ name, params }: { name: ClientEvent; params?: Record<string, unknown> }) {
  useEffect(() => {
    track(name, params);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return null;
}
