/** Pure presentation helpers for the public viewer (no DB / IO). */

import type { League } from "@/lib/db/schema";

export function structureLabel(structure: League["structure"]): string {
  return structure === "double" ? "Double round-robin" : "Single round-robin";
}

/** Whether this league reached (or will reach) a knockout playoff. */
export function structureLine(league: League): string {
  const base = structureLabel(league.structure);
  if (league.state === "knockout" || league.state === "complete") {
    return `${base} → playoff`;
  }
  return base;
}

export type StatePill = {
  label: string;
  /** class suffix for `.pill` (live | done | setup | gone). */
  pill: "live" | "done" | "setup" | "gone";
  led: boolean;
};

export function statePill(state: League["state"]): StatePill {
  switch (state) {
    case "setup":
      return { label: "Setup", pill: "setup", led: false };
    case "group":
      return { label: "Live", pill: "live", led: true };
    case "knockout":
      return { label: "Live", pill: "live", led: true };
    case "complete":
      return { label: "Complete", pill: "done", led: false };
    case "abandoned":
      return { label: "Abandoned", pill: "gone", led: false };
    default:
      return { label: state, pill: "gone", led: false };
  }
}

export function stageLabel(state: League["state"]): string {
  switch (state) {
    case "setup":
      return "Setup";
    case "group":
      return "Group stage";
    case "knockout":
      return "Knockout";
    case "complete":
      return "Final standings";
    case "abandoned":
      return "Abandoned";
    default:
      return state;
  }
}

export function monthYear(date: Date | string | null | undefined): string {
  if (!date) return "";
  const d = typeof date === "string" ? new Date(date) : date;
  return d.toLocaleString("en-US", { month: "short", year: "numeric" });
}

export function fullDate(date: Date | string | null | undefined): string {
  if (!date) return "";
  const d = typeof date === "string" ? new Date(date) : date;
  return d.toLocaleString("en-US", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}
