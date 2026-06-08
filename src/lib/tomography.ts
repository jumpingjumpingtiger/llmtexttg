import { randomUUID } from "crypto";
import {
  chatJSON,
  isMock,
  mockMeta,
  mockSlice,
  type ChatMessage,
} from "@/lib/llm";
import {
  META_SYSTEM_PROMPT,
  SLICE_SYSTEM_PROMPT,
  buildMetaPrompt,
  buildSlicePrompt,
  buildBatchSlicePrompt,
  type SlicePromptItem,
} from "@/lib/llm/prompts";
import type {
  ActorLLM,
  EventLLM,
  NovelMeta,
  SliceLLM,
} from "@/lib/types";

export const DEFAULT_SLICE_LENGTH = 800;
/** Max characters fed to the LLM for the meta scan (truncated to stay within context). */
const META_MAX_CHARS = 16000;
/** In mock mode, guarantee at least this many slices so the demo scrub is smooth and dense. */
const MOCK_MIN_SLICES = 80;

/** How many slices to pack into a single LLM call (token-efficient batching). */
export const SLICE_BATCH_SIZE = Math.max(
  1,
  Number(process.env.LLM_SLICE_BATCH || 6)
);
/** How many LLM calls to run in parallel. */
export const SLICE_CONCURRENCY = Math.max(
  1,
  Number(process.env.LLM_CONCURRENCY || 4)
);

/** Split the novel into slices of N characters. */
export function sliceText(text: string, n: number): string[] {
  const slices: string[] = [];
  const len = text.length;
  for (let i = 0; i < len; i += n) {
    slices.push(text.slice(i, i + n));
  }
  return slices.length ? slices : [""];
}

/** Meta scan: produce NovelMeta (time/position axes, actors, events). */
export async function scanMeta(
  text: string,
  title: string | undefined,
  sliceLength: number
): Promise<NovelMeta> {
  const total_slices = sliceText(text, sliceLength).length;
  const novel_id = randomUUID();
  const base = {
    novel_id,
    created_at: new Date().toISOString(),
    slice_length: sliceLength,
    total_slices,
    char_count: text.length,
  };

  if (isMock()) {
    const m = mockMeta(text);
    return {
      ...base,
      // Ensure a generous slice count for the demo even if the pasted text is short.
      total_slices: Math.max(total_slices, MOCK_MIN_SLICES),
      title: title || m.title,
      time_axis: m.time_axis,
      position_axis: m.position_axis,
      actor_meta: m.actor_meta,
      event_meta: m.event_meta,
    };
  }

  const sample = text.length > META_MAX_CHARS ? text.slice(0, META_MAX_CHARS) : text;
  const messages: ChatMessage[] = [
    { role: "system", content: META_SYSTEM_PROMPT },
    { role: "user", content: buildMetaPrompt(sample) },
  ];
  const parsed = await chatJSON<{
    title?: string;
    time_axis: NovelMeta["time_axis"];
    position_axis: NovelMeta["position_axis"];
    actor_meta: NovelMeta["actor_meta"];
    event_meta: NovelMeta["event_meta"];
  }>(messages);

  return {
    ...base,
    title: title || parsed.title || "Untitled Novel",
    time_axis: parsed.time_axis || [],
    position_axis: parsed.position_axis || [],
    actor_meta: parsed.actor_meta || [],
    event_meta: parsed.event_meta || [],
  };
}

function metaContextJson(meta: NovelMeta): string {
  return JSON.stringify({
    time_axis: meta.time_axis,
    position_axis: meta.position_axis,
    actor_meta: meta.actor_meta,
    event_meta: meta.event_meta,
  });
}

function normalizeEvents(
  sliceNo: number,
  events?: Omit<EventLLM, "slice_no">[]
): EventLLM[] {
  return (events || []).map((e) => ({
    slice_no: sliceNo,
    event_no: e.event_no,
    time_no: e.time_no,
    position_no: e.position_no,
    word_cnt: e.word_cnt,
    end: !!e.end,
  }));
}

function normalizeActors(
  sliceNo: number,
  actors?: Omit<ActorLLM, "slice_no">[]
): ActorLLM[] {
  return (actors || []).map((a) => ({
    slice_no: sliceNo,
    actor_no: a.actor_no,
    time_no: a.time_no,
    position_no: a.position_no,
    word_cnt: a.word_cnt,
    end: !!a.end,
  }));
}

/** Analyze a single slice -> its event_llm / actor_llm records. */
export async function analyzeSlice(
  meta: NovelMeta,
  sliceNo: number,
  sliceContent: string
): Promise<SliceLLM> {
  const preview = sliceContent.slice(0, 120);

  if (isMock()) {
    const { events, actors } = mockSlice(meta, sliceNo, sliceContent);
    return { slice_no: sliceNo, text_preview: preview, events, actors };
  }

  const messages: ChatMessage[] = [
    { role: "system", content: SLICE_SYSTEM_PROMPT },
    { role: "user", content: buildSlicePrompt(metaContextJson(meta), sliceNo, sliceContent) },
  ];

  try {
    const parsed = await chatJSON<{
      events?: Omit<EventLLM, "slice_no">[];
      actors?: Omit<ActorLLM, "slice_no">[];
    }>(messages);
    return {
      slice_no: sliceNo,
      text_preview: preview,
      events: normalizeEvents(sliceNo, parsed.events),
      actors: normalizeActors(sliceNo, parsed.actors),
    };
  } catch (err) {
    // Still failing after retries (incl. non-JSON refusals): degrade to an empty
    // slice so the whole tomography pipeline does not break.
    console.warn(
      `[slice ${sliceNo}] LLM parse failed, degrading to empty slice:`,
      err instanceof Error ? err.message : err
    );
    return {
      slice_no: sliceNo,
      text_preview: preview,
      events: [],
      actors: [],
      degraded: true,
    };
  }
}

/**
 * Analyze several slices in one LLM call (token-efficient batching).
 * Falls back to per-slice degraded results if the batch response can't be parsed.
 */
export async function analyzeSliceBatch(
  meta: NovelMeta,
  items: SlicePromptItem[]
): Promise<SliceLLM[]> {
  if (items.length === 0) return [];

  if (isMock()) {
    return items.map((it) => {
      const { events, actors } = mockSlice(meta, it.slice_no, it.text);
      return {
        slice_no: it.slice_no,
        text_preview: it.text.slice(0, 120),
        events,
        actors,
      };
    });
  }

  // A single slice doesn't benefit from the batch wrapper.
  if (items.length === 1) {
    return [await analyzeSlice(meta, items[0].slice_no, items[0].text)];
  }

  const messages: ChatMessage[] = [
    { role: "system", content: SLICE_SYSTEM_PROMPT },
    { role: "user", content: buildBatchSlicePrompt(metaContextJson(meta), items) },
  ];

  try {
    const parsed = await chatJSON<{
      slices?: {
        slice_no: number;
        events?: Omit<EventLLM, "slice_no">[];
        actors?: Omit<ActorLLM, "slice_no">[];
      }[];
    }>(messages);

    const bySlice = new Map(
      (parsed.slices || []).map((s) => [s.slice_no, s])
    );
    return items.map((it) => {
      const found = bySlice.get(it.slice_no);
      return {
        slice_no: it.slice_no,
        text_preview: it.text.slice(0, 120),
        events: normalizeEvents(it.slice_no, found?.events),
        actors: normalizeActors(it.slice_no, found?.actors),
        degraded: found ? undefined : true,
      };
    });
  } catch (err) {
    console.warn(
      `[slices ${items[0].slice_no}-${items[items.length - 1].slice_no}] batch parse failed, degrading:`,
      err instanceof Error ? err.message : err
    );
    return items.map((it) => ({
      slice_no: it.slice_no,
      text_preview: it.text.slice(0, 120),
      events: [],
      actors: [],
      degraded: true,
    }));
  }
}

/** Run async tasks with a bounded concurrency pool, preserving input order. */
export async function runWithConcurrency<I, O>(
  inputs: I[],
  limit: number,
  worker: (input: I, index: number) => Promise<O>
): Promise<O[]> {
  const results = new Array<O>(inputs.length);
  let cursor = 0;
  const run = async () => {
    while (cursor < inputs.length) {
      const i = cursor++;
      results[i] = await worker(inputs[i], i);
    }
  };
  const pool = Array.from({ length: Math.min(limit, inputs.length) }, run);
  await Promise.all(pool);
  return results;
}

/** Split an array into chunks of `size`. */
export function chunk<T>(arr: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}
