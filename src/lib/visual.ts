import type { EventCircle, NovelMeta, SliceLLM } from "@/lib/types";

// Muted palette that stays distinguishable on a light gray-white background.
export const PALETTE = [
  "#64748b",
  "#0ea5e9",
  "#8b5cf6",
  "#ec4899",
  "#10b981",
  "#f59e0b",
  "#ef4444",
  "#14b8a6",
  "#6366f1",
  "#84cc16",
  "#f97316",
  "#06b6d4",
];

/** Deterministic pseudo-random so a given `no` keeps a stable center (no jitter on scrub). */
function rand(seed: number): number {
  const x = Math.sin(seed * 91.7 + 13.13) * 43758.5453;
  return x - Math.floor(x);
}

export type Mode = "event" | "actor";

interface Acc {
  no: number;
  name: string;
  s: number;
  time_no: number;
  position_no: number;
  ended: boolean;
}

/**
 * Compute the circles that should be visible up to slice `uptoSlice`.
 * Rules (per spec):
 *  - First appearance -> draw a circle at a fixed random spot in the cell, area = cumulative word count
 *  - Reappearance     -> accumulate s += word_cnt, recompute radius
 *  - end=true         -> erase the circle (not returned)
 */
export function computeCircles(
  meta: NovelMeta,
  slices: SliceLLM[],
  uptoSlice: number,
  mode: Mode
): EventCircle[] {
  const acc = new Map<number, Acc>();
  const nameOf = (no: number): string => {
    if (mode === "event") {
      return meta.event_meta.find((e) => e.event_no === no)?.event_name ?? `Event#${no}`;
    }
    return meta.actor_meta.find((a) => a.actor_no === no)?.actor_name ?? `Actor#${no}`;
  };

  const ordered = [...slices]
    .filter((s) => s.slice_no <= uptoSlice)
    .sort((a, b) => a.slice_no - b.slice_no);

  for (const slice of ordered) {
    const records = mode === "event" ? slice.events : slice.actors;
    for (const r of records) {
      const no = mode === "event" ? (r as any).event_no : (r as any).actor_no;
      const entry =
        acc.get(no) ||
        ({ no, name: nameOf(no), s: 0, time_no: r.time_no, position_no: r.position_no, ended: false } as Acc);
      entry.s += r.word_cnt;
      entry.time_no = r.time_no;
      entry.position_no = r.position_no;
      if (r.end) entry.ended = true;
      acc.set(no, entry);
    }
  }

  const out: EventCircle[] = [];
  for (const entry of acc.values()) {
    if (entry.ended) continue; // event ended -> circle disappears
    out.push({
      event_no: entry.no,
      event_name: entry.name,
      s: entry.s,
      time_no: entry.time_no,
      position_no: entry.position_no,
      p: { fx: 0.25 + rand(entry.no * 3 + 1) * 0.5, fy: 0.25 + rand(entry.no * 7 + 2) * 0.5 },
      colorIndex: entry.no % PALETTE.length,
    });
  }
  return out;
}
