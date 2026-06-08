import type {
  ActorLLM,
  EventLLM,
  NovelMeta,
  TimeNode,
  PositionNode,
  ActorMeta,
  EventMeta,
} from "@/lib/types";

// ---------------------------------------------------------------------------
// Mock LLM — ships with a curated dataset of a classic novel
// (Jane Austen's "Pride and Prejudice") so that mock mode renders a coherent,
// story-true tomography for demos without any API key.
//
// Each event/actor carries a narrative window [start, end] expressed as a
// fraction (0..1) of the whole story, plus the grid cell (time_no, position_no)
// it lives in. As the slice axis is scrubbed, circles appear at the right
// narrative moment, grow as word count accumulates, and vanish when their arc
// concludes (end < ~1.0). Main characters persist to the finale.
// ---------------------------------------------------------------------------

// Horizontal time axis — phases of the story.
const TIME_AXIS: TimeNode[] = [
  { time_no: 0, time_name: "Autumn at Meryton" },
  { time_no: 1, time_name: "The Netherfield Ball" },
  { time_no: 2, time_name: "Winter Apart" },
  { time_no: 3, time_name: "Spring at Rosings" },
  { time_no: 4, time_name: "Summer at Pemberley" },
  { time_no: 5, time_name: "Lydia's Crisis" },
  { time_no: 6, time_name: "The Engagements" },
];

// Vertical location axis.
const POSITION_AXIS: PositionNode[] = [
  { position_no: 0, position_name: "Longbourn" },
  { position_no: 1, position_name: "Meryton" },
  { position_no: 2, position_name: "Netherfield" },
  { position_no: 3, position_name: "Hunsford & Rosings" },
  { position_no: 4, position_name: "Pemberley" },
  { position_no: 5, position_name: "London & Brighton" },
];

interface MockUnit {
  no: number;
  name: string;
  time_no: number;
  position_no: number;
  /** Narrative window as a fraction of the whole story (0..1). */
  start: number;
  end: number;
  /** Relative prominence; scales the per-slice word count. */
  weight: number;
}

// Key events of the novel, placed on the (time, location) grid along their arc.
// Windows are intentionally wide and overlapping so that, at most points along
// the slice axis, several circles are visible appearing/growing/vanishing at once.
const EVENTS: MockUnit[] = [
  { no: 0, name: "Bingley Arrives at Netherfield", time_no: 0, position_no: 2, start: 0.0, end: 0.2, weight: 1 },
  { no: 1, name: "The Meryton Assembly", time_no: 0, position_no: 1, start: 0.02, end: 0.24, weight: 1.2 },
  { no: 2, name: "Elizabeth Meets Wickham", time_no: 0, position_no: 1, start: 0.1, end: 0.32, weight: 1 },
  { no: 3, name: "Jane Falls Ill at Netherfield", time_no: 1, position_no: 2, start: 0.12, end: 0.34, weight: 1.1 },
  { no: 4, name: "The Netherfield Ball", time_no: 1, position_no: 2, start: 0.2, end: 0.42, weight: 1.4 },
  { no: 5, name: "Mr. Collins's Proposal", time_no: 2, position_no: 0, start: 0.28, end: 0.48, weight: 1.1 },
  { no: 6, name: "Charlotte Weds Mr. Collins", time_no: 2, position_no: 0, start: 0.34, end: 0.56, weight: 0.9 },
  { no: 7, name: "Wickham's Slander of Darcy", time_no: 2, position_no: 1, start: 0.18, end: 0.5, weight: 1.2 },
  { no: 8, name: "Bingley Departs for London", time_no: 2, position_no: 5, start: 0.36, end: 0.56, weight: 1 },
  { no: 9, name: "Visit to Hunsford", time_no: 3, position_no: 3, start: 0.44, end: 0.64, weight: 1 },
  { no: 10, name: "Darcy's First Proposal", time_no: 3, position_no: 3, start: 0.48, end: 0.66, weight: 1.6 },
  { no: 11, name: "Darcy's Letter", time_no: 3, position_no: 3, start: 0.56, end: 0.74, weight: 1.3 },
  { no: 12, name: "Tour of Derbyshire", time_no: 4, position_no: 4, start: 0.62, end: 0.8, weight: 1 },
  { no: 13, name: "Visit to Pemberley", time_no: 4, position_no: 4, start: 0.66, end: 0.84, weight: 1.4 },
  { no: 14, name: "Lydia Elopes with Wickham", time_no: 5, position_no: 5, start: 0.74, end: 0.9, weight: 1.5 },
  { no: 15, name: "Darcy Intervenes in London", time_no: 5, position_no: 5, start: 0.8, end: 0.94, weight: 1.2 },
  { no: 16, name: "Bingley & Jane Engaged", time_no: 6, position_no: 0, start: 0.86, end: 0.99, weight: 1.2 },
  { no: 17, name: "Darcy's Second Proposal", time_no: 6, position_no: 0, start: 0.9, end: 1.0, weight: 1.7 },
  // Long-running background threads keep the grid populated across the story.
  { no: 18, name: "Society Gossip at Meryton", time_no: 1, position_no: 1, start: 0.05, end: 0.62, weight: 0.7 },
  { no: 19, name: "Letters Between the Sisters", time_no: 2, position_no: 5, start: 0.18, end: 0.86, weight: 0.6 },
  { no: 20, name: "Mrs. Bennet's Matchmaking", time_no: 0, position_no: 0, start: 0.0, end: 0.7, weight: 0.6 },
];

// Principal characters. Main leads persist to the finale (end = 1.0);
// minor arcs conclude earlier and their circles fade out.
const ACTORS: MockUnit[] = [
  { no: 0, name: "Elizabeth Bennet", time_no: 3, position_no: 0, start: 0.0, end: 1.0, weight: 1.8 },
  { no: 1, name: "Mr. Darcy", time_no: 3, position_no: 3, start: 0.04, end: 1.0, weight: 1.7 },
  { no: 2, name: "Jane Bennet", time_no: 1, position_no: 2, start: 0.0, end: 1.0, weight: 1.2 },
  { no: 3, name: "Mr. Bingley", time_no: 0, position_no: 2, start: 0.0, end: 1.0, weight: 1.2 },
  { no: 4, name: "Mr. Wickham", time_no: 2, position_no: 1, start: 0.2, end: 0.92, weight: 1.1 },
  { no: 5, name: "Mr. Collins", time_no: 3, position_no: 3, start: 0.28, end: 0.7, weight: 0.9 },
  { no: 6, name: "Lydia Bennet", time_no: 5, position_no: 5, start: 0.0, end: 0.94, weight: 1 },
  { no: 7, name: "Lady Catherine de Bourgh", time_no: 3, position_no: 3, start: 0.46, end: 1.0, weight: 1 },
  { no: 8, name: "Mrs. Bennet", time_no: 0, position_no: 0, start: 0.0, end: 1.0, weight: 1 },
  { no: 9, name: "Charlotte Lucas", time_no: 3, position_no: 3, start: 0.3, end: 0.72, weight: 0.8 },
  { no: 10, name: "Caroline Bingley", time_no: 1, position_no: 2, start: 0.05, end: 0.7, weight: 0.8 },
];

/** Simple deterministic hash -> [0,1) */
function rand(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

export function mockMeta(_text: string): {
  title: string;
  time_axis: TimeNode[];
  position_axis: PositionNode[];
  actor_meta: ActorMeta[];
  event_meta: EventMeta[];
} {
  return {
    title: "Pride and Prejudice (Demo)",
    time_axis: TIME_AXIS,
    position_axis: POSITION_AXIS,
    actor_meta: ACTORS.map((a) => ({ actor_no: a.no, actor_name: a.name })),
    event_meta: EVENTS.map((e) => ({ event_no: e.no, event_name: e.name })),
  };
}

/** Story progress (0..1) for a given slice. */
function fractionOf(sliceNo: number, total: number): number {
  return total > 1 ? sliceNo / (total - 1) : 0;
}

function emit<T extends "event" | "actor">(
  units: MockUnit[],
  sliceNo: number,
  total: number,
  baseWord: number,
  kind: T
): T extends "event" ? EventLLM[] : ActorLLM[] {
  const f = fractionOf(sliceNo, total);
  const step = total > 1 ? 1 / (total - 1) : 1;
  const out: (EventLLM | ActorLLM)[] = [];

  for (const u of units) {
    if (f < u.start - 1e-9 || f > u.end + 1e-9) continue;
    // Persistent leads (end ~= 1.0) never end; mid-story arcs vanish once passed.
    const concludesEarly = u.end < 0.999;
    const passed = f + step > u.end + 1e-9;
    const end = concludesEarly && passed;
    const word_cnt = Math.max(
      20,
      Math.round(baseWord * u.weight * (0.6 + rand(u.no * 3 + sliceNo) * 0.8))
    );
    const common = {
      slice_no: sliceNo,
      time_no: u.time_no,
      position_no: u.position_no,
      word_cnt,
      end,
    };
    out.push(
      kind === "event"
        ? ({ ...common, event_no: u.no } as EventLLM)
        : ({ ...common, actor_no: u.no } as ActorLLM)
    );
  }

  return out as T extends "event" ? EventLLM[] : ActorLLM[];
}

export function mockSlice(
  meta: NovelMeta,
  sliceNo: number,
  sliceText: string
): { events: EventLLM[]; actors: ActorLLM[] } {
  const total = Math.max(1, meta.total_slices);
  const baseWord = Math.max(40, Math.round(sliceText.length / 4));

  return {
    events: emit(EVENTS, sliceNo, total, baseWord, "event"),
    actors: emit(ACTORS, sliceNo, total, baseWord, "actor"),
  };
}
