"use client";
import { useState } from "react";
import type { Anchor } from "./decision-pilot";
export function studioKey(owner: string, anchor: Anchor, field: string) {
  return (
    "diversify:review:v1:" +
    JSON.stringify([
      owner,
      anchor.project,
      anchor.version,
      anchor.mainId,
      anchor.hash,
      field,
    ])
  );
}
// Same tab, owner and exact revision only. Main stays authoritative.
export function useStudioText(anchor: Anchor, field: string, initial = "") {
  const [cache] = useState(() => {
    try {
      const owner = JSON.parse(localStorage.getItem("user") || "null")?.id;
      if (typeof owner === "string" && owner)
        return studioKey(owner, anchor, field);
    } catch {}
    return null;
  });
  const [value, set] = useState(() => {
    try {
      return cache ? (sessionStorage.getItem(cache) ?? initial) : initial;
    } catch {
      return initial;
    }
  });
  const [available, report] = useState(!!cache);
  function update(next: string) {
    set(next);
    if (cache)
      try {
        if (next === initial) sessionStorage.removeItem(cache);
        else sessionStorage.setItem(cache, next);
        report(true);
      } catch {
        report(false);
      }
  }
  return [value, update, available] as const;
}
