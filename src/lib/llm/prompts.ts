// ---------------------------------------------------------------------------
// Prompt templates for the LLM passes
//  1. Meta scan (whole-novel structure)
//  2. Slice scan -> event_llm / actor_llm (single or batched)
// ---------------------------------------------------------------------------

export const META_SYSTEM_PROMPT = `You are a senior narrative-structure analyst who performs "tomography"-style structured parsing of fiction.
Your job is to read an entire novel (or a long excerpt) and extract four kinds of global metadata.
Always respond with strict JSON only — no extra prose and no Markdown code fences.`;

export function buildMetaPrompt(text: string): string {
  return `Scan the whole novel below and extract four kinds of metadata:

1. time_axis (the horizontal time axis): time nodes that appear in the novel, numbered by their order of first appearance.
   - time_no: zero-based sequential index
   - time_name: short description of the time node, e.g. "300 years ago", "present day", "three days later"

2. position_axis (the vertical location axis): location nodes that appear, numbered by their order of first appearance.
   - position_no: zero-based sequential index
   - position_name: location name

3. actor_meta: every named or otherwise notable character.
   - actor_no: zero-based sequential index
   - actor_name: character name (use their role/occupation if unnamed, e.g. "Innkeeper")

4. event_meta: the key events in the novel; choose the granularity yourself (about 5-30 events).
   - event_no: zero-based sequential index
   - event_name: short event name

Respond with strictly this JSON structure (no explanations, no \`\`\` fences):
{
  "title": "inferred novel title or theme (<= 6 words)",
  "time_axis": [{"time_no":0,"time_name":"..."}],
  "position_axis": [{"position_no":0,"position_name":"..."}],
  "actor_meta": [{"actor_no":0,"actor_name":"..."}],
  "event_meta": [{"event_no":0,"event_name":"..."}]
}

Novel text:
"""
${text}
"""`;
}

export const SLICE_SYSTEM_PROMPT = `You are a novel tomography analyzer. You receive the novel's global metadata (time axis, location axis, actors, events) and one or more text slices.
For each slice you must determine which known events and actors appear, how many characters each occupies, which time node and location node they map to, and whether they globally end after that slice.
Always respond with strict JSON only — no extra prose and no Markdown code fences.`;

export function buildSlicePrompt(
  metaJson: string,
  sliceNo: number,
  sliceText: string
): string {
  return `Global metadata (time_axis / position_axis / actor_meta / event_meta):
${metaJson}

Current slice_no = ${sliceNo}.
Analyze the text slice below and produce tomography records for the [events] and [actors] that appear in it:

- events: each event appearing in the slice
  - event_no: the event index from event_meta (must reuse the known index)
  - time_no: the time node index (from time_axis) this event maps to in this slice
  - position_no: the location node index (from position_axis) this event maps to in this slice
  - word_cnt: approximate number of characters this event occupies in this slice (integer)
  - end: boolean, true if the novel never describes this event again, otherwise false

- actors: each actor appearing in the slice
  - actor_no: the actor index from actor_meta
  - time_no, position_no, word_cnt, end: same meaning as above

Only output events/actors that actually appear in this slice. Respond with strictly this JSON (no explanations, no \`\`\` fences):
{
  "events": [{"event_no":0,"time_no":0,"position_no":0,"word_cnt":120,"end":false}],
  "actors": [{"actor_no":0,"time_no":0,"position_no":0,"word_cnt":90,"end":false}]
}

Text slice:
"""
${sliceText}
"""`;
}

/** A slice item for batched analysis. */
export interface SlicePromptItem {
  slice_no: number;
  text: string;
}

/**
 * Batched slice prompt: analyze several slices in a single LLM call.
 * Shares the metadata context once, saving tokens and round trips.
 */
export function buildBatchSlicePrompt(
  metaJson: string,
  items: SlicePromptItem[]
): string {
  const slicesBlock = items
    .map(
      (it) => `--- slice_no ${it.slice_no} ---
"""
${it.text}
"""`
    )
    .join("\n\n");

  return `Global metadata (time_axis / position_axis / actor_meta / event_meta):
${metaJson}

You are given ${items.length} consecutive text slices. Analyze EACH slice independently and produce tomography records for the [events] and [actors] that appear in it.

For every event record provide: event_no (index from event_meta), time_no (from time_axis), position_no (from position_axis), word_cnt (integer char count within that slice), end (true if the event never appears again).
For every actor record provide: actor_no (index from actor_meta), time_no, position_no, word_cnt, end.
Only output items that actually appear in a given slice.

Respond with strictly this JSON, one entry per slice keyed by its slice_no (no explanations, no \`\`\` fences):
{
  "slices": [
    {
      "slice_no": 0,
      "events": [{"event_no":0,"time_no":0,"position_no":0,"word_cnt":120,"end":false}],
      "actors": [{"actor_no":0,"time_no":0,"position_no":0,"word_cnt":90,"end":false}]
    }
  ]
}

Slices:
${slicesBlock}`;
}
