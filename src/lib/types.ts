// ---------------------------------------------------------------------------
// Core data models for Novel Tomography (LLM-based text tomography / llmtt)
// ---------------------------------------------------------------------------

/** Time-axis node (horizontal axis) */
export interface TimeNode {
  /** Time node order; 0 = first time node appearing in the book */
  time_no: number;
  /** Time node description, e.g. "300 years ago", "three days ago" */
  time_name: string;
}

/** Location-axis node (vertical axis) */
export interface PositionNode {
  /** Location node order; 0 = first location appearing in the book */
  position_no: number;
  /** Location node name */
  position_name: string;
}

/** Actor metadata */
export interface ActorMeta {
  /** Actor appearance order */
  actor_no: number;
  /** Actor name (use role/occupation if unnamed) */
  actor_name: string;
}

/** Event metadata */
export interface EventMeta {
  /** Event appearance order */
  event_no: number;
  /** Event name */
  event_name: string;
}

/** Whole-novel scan result: novel-level metadata */
export interface NovelMeta {
  novel_id: string;
  title: string;
  created_at: string;
  /** Slice length N (characters) */
  slice_length: number;
  /** Total number of slices */
  total_slices: number;
  /** Character count of the source text */
  char_count: number;
  time_axis: TimeNode[];
  position_axis: PositionNode[];
  actor_meta: ActorMeta[];
  event_meta: EventMeta[];
}

/**
 * Tomography record of an event within a single slice.
 * event_llm(slice_no, event_no, time_no, position_no, word_cnt, end)
 */
export interface EventLLM {
  slice_no: number;
  event_no: number;
  time_no: number;
  position_no: number;
  /** Characters this event occupies in this slice */
  word_cnt: number;
  /** Whether the event globally ends (never appears again) */
  end: boolean;
}

/**
 * Tomography record of an actor within a single slice (supplementary feature).
 * actor_llm(actor_no, time_no, position_no, word_cnt, end)
 */
export interface ActorLLM {
  slice_no: number;
  actor_no: number;
  time_no: number;
  position_no: number;
  word_cnt: number;
  end: boolean;
}

/** Tomography data for a single slice: slice_llm -> slice_no -> event_llm[] */
export interface SliceLLM {
  slice_no: number;
  /** Source-text preview (for debugging / hover tooltips) */
  text_preview: string;
  events: EventLLM[];
  actors: ActorLLM[];
  /** Empty slice produced after an LLM parse failure (should not be cached, so it can be retried) */
  degraded?: boolean;
}

/** Render layer: a visible event circle event_cir(s, p, event_no, event_name) */
export interface EventCircle {
  event_no: number;
  event_name: string;
  /** Cumulative word count s = sum(word_cnt) */
  s: number;
  /** Center position p (normalized 0-1 offset within the cell) */
  p: { fx: number; fy: number };
  time_no: number;
  position_no: number;
  /** Color index */
  colorIndex: number;
}

/** Supported LLM providers */
export type LLMProvider =
  | "mock"
  | "openai"
  | "anthropic"
  | "gemini"
  | "doubao"
  | "alibaba"
  | "deepseek";
