[📖 README](README.md) &nbsp;&nbsp; [👥 Contributing](CONTRIBUTING.md) &nbsp;&nbsp; [⚖️ License](LICENSE) &nbsp;&nbsp;
# Novel Tomography Agent · LLM-based text tomography (llmtt)

Perform a CT/MR-style "tomography" scan of a novel. Upload a story and an LLM parses its **time axis, location axis, actors, and events**, then slices the text by character count and analyzes each slice. Drag the slice axis on the dashboard to watch each event appear as a colored circle that **grows as its word count accumulates and disappears when the event ends**.

## Overview

![Novel Tomography Agent — project overview](./assets/introduce.jpeg)

## Vedios
[![Demo](./assets/mainlogo.jpg)](https://www.youtube.com/watch?v=sd1jbKcgBMQ)


## Features

- **Meta scan**: the LLM extracts `time_axis` (horizontal time axis), `position_axis` (vertical location axis), `actor_meta` (actors), and `event_meta` (events).
- **Slice scan**: the text is split into `N`-character slices; each slice produces `event_llm(slice_no, event_no, time_no, position_no, word_cnt, end)` plus a supplementary `actor_llm`.
- **Batched + concurrent processing**: slices are packed into token-efficient batches (`LLM_SLICE_BATCH` per LLM call) and several calls run in parallel (`LLM_CONCURRENCY`) via `POST /api/slices`, so large novels process quickly without wasting tokens on per-slice round trips.
- **Tomography visualization**: a grid with time on the horizontal axis and location on the vertical axis. Drag the slice axis to cumulatively load `slice_llm` data; a circle's area equals its cumulative word count `s`, and it vanishes when the event ends. Includes Event/Actor modes, autoplay, and click-to-reveal full labels.
- **Resilient LLM layer**: automatic retries with exponential backoff on rate limits, transient errors, and non-JSON refusals; per-slice graceful degradation so one bad slice never breaks the pipeline.
- **Multi-LLM**: OpenAI / Anthropic / Gemini / Doubao / Alibaba (Qwen) / DeepSeek via the OpenAI-compatible protocol. **Falls back to built-in mock data when no key is set.**
- **Pluggable storage**: local filesystem (default, for debugging) or Alibaba Cloud OSS.

## Tech stack

Next.js 14 (App Router) · TypeScript · Tailwind CSS · SVG visualization.

## Quick start

```bash
npm install
cp .env.example .env.local   # optional: add an LLM key; without one, mock data is used
npm run dev
```

Open http://localhost:3000 , paste a novel (or upload a `.txt`), and click "Run tomography".

## Configuration

See `.env.example`:

- `LLM_PROVIDER`: `mock` | `openai` | `anthropic` | `gemini` | `doubao` | `alibaba` | `deepseek`
- The matching `*_API_KEY`; override defaults with `LLM_BASE_URL` / `LLM_MODEL`.
- `LLM_MAX_RETRIES`, `LLM_JSON_MODE`, `LLM_SLICE_BATCH`, `LLM_CONCURRENCY` tune resilience and throughput.
- `STORAGE_DRIVER`: `local` (default) | `oss` (requires `npm i ali-oss` and the `OSS_*` settings).

## Storage layout

```
<data root>/<novelId>/
  meta.json              # NovelMeta (axes / actors / events)
  raw.txt                # source text
  slices/<slice_no>.json # one file per slice, for efficient range loading
```

> Hierarchical `slice_llm -> slice_no -> event_llm` storage: each `slice_no` is its own small file, so "load slices m..n" is a cheap range read.

## API

| Method | Path | Description |
| --- | --- | --- |
| POST | `/api/analyze` | Meta scan; persists `NovelMeta`, returns `meta` and `llm` |
| POST | `/api/slices` | Process a range `{novel_id, from, to}` with batching + concurrency |
| POST | `/api/slice` | Process a single slice `{novel_id, slice_no}` |
| GET | `/api/tomography/:id/meta` | Read novel metadata |
| GET | `/api/tomography/:id/slices?from=m&to=n` | Read slices m..n |
| GET | `/api/novels` | List scan history |

## Visualization rules

When the slice axis reaches slice `n`, the cumulative `event_llm` records are reduced as follows:

1. First appearance → draw a circle at a fixed random point in cell `(time_no, position_no)` with area `s = Σ word_cnt`.
2. Reappearance → `s += word_cnt`, recompute the radius.
3. `end=true` → erase the circle.

Circle centers are derived deterministically from `event_no` (no jitter while scrubbing); radii auto-scale to fit the cells. Long axis and circle labels are truncated with an ellipsis — hover for a native tooltip or click to pin the full name in the detail bar.
