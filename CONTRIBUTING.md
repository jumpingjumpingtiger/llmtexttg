# Contributing to llmtt

Thank you for your interest in **Novel Tomography Agent** (llmtt). Contributions of all kinds are welcome — bug fixes, features, documentation, mock data, and new LLM provider integrations.

By contributing, you agree that your work will be released under the [MIT License](LICENSE).

## Table of contents

- [Getting started](#getting-started)
- [Ways to contribute](#ways-to-contribute)
- [Development workflow](#development-workflow)
- [Project structure](#project-structure)
- [Code guidelines](#code-guidelines)
- [Testing before you submit](#testing-before-you-submit)
- [Pull requests](#pull-requests)
- [Reporting issues](#reporting-issues)

## Getting started

### Prerequisites

- Node.js 18+ (20+ recommended)
- npm 9+

### Local setup

```bash
git clone <your-fork-url>
cd llmtexttg
npm install
cp .env.example .env.local
npm run dev
```

Open http://localhost:3000. With no API key configured, the app uses **mock mode** and the built-in *Pride and Prejudice* demo dataset — no LLM credentials required for most UI and pipeline work.

### Environment variables

See `.env.example` for the full list. Common settings during development:

| Variable | Purpose |
| --- | --- |
| `LLM_PROVIDER=mock` | Offline demo; no API key needed |
| `STORAGE_DRIVER=local` | Store scan data under `.data/` (default) |
| `LLM_SLICE_BATCH` / `LLM_CONCURRENCY` | Tune batch slice throughput |

Never commit `.env.local` or any file containing API keys.

## Ways to contribute

- **Bug fixes** — crashes, incorrect tomography rendering, API errors, retry/parse edge cases
- **Features** — visualization improvements, export formats, new analysis dimensions
- **LLM providers** — add or fix integrations in `src/lib/llm/`
- **Prompts** — improve meta/slice/batch prompts in `src/lib/llm/prompts.ts`
- **Mock data** — extend or refine demo datasets in `src/lib/llm/mock.ts`
- **Documentation** — README, API notes, inline comments
- **Performance** — batching, caching, storage layout

If you plan a large change, open an issue first so we can align on approach before you invest significant time.

## Development workflow

1. **Fork** the repository and create a branch from `main`:
   ```bash
   git checkout -b feat/short-description
   ```
2. **Make your changes** in focused, reviewable commits.
3. **Run checks** (see below).
4. **Push** to your fork and open a pull request against `main`.

Use clear branch names, for example:

- `fix/slice-retry-on-refusal`
- `feat/export-tomography-json`
- `docs/contributing-zh`

## Project structure

```
src/
├── app/
│   ├── page.tsx                    # Main UI (upload, progress, dashboard)
│   ├── api/
│   │   ├── analyze/                # Meta scan
│   │   ├── slice/                  # Single-slice processing
│   │   ├── slices/                 # Batched + concurrent slice processing
│   │   └── tomography/[novelId]/   # Load meta & slice data
├── components/
│   └── TomographyDashboard.tsx     # SVG tomography visualization
└── lib/
    ├── types.ts                    # Core data models
    ├── tomography.ts               # Slice pipeline & batching
    ├── visual.ts                   # Circle computation for rendering
    ├── llm/                        # Provider abstraction, prompts, mock
    └── storage/                    # Local FS & OSS drivers
```

**Data flow (high level)**

1. `POST /api/analyze` → LLM meta scan → `NovelMeta` saved
2. `POST /api/slices` → batched slice analysis → `event_llm` / `actor_llm` per slice
3. Frontend loads slices and `computeCircles()` drives the dashboard

## Code guidelines

- **TypeScript** — keep types in `src/lib/types.ts`; prefer strict, explicit types over `any`.
- **Minimal scope** — one logical change per PR; avoid unrelated refactors.
- **Match existing style** — naming, imports (`@/…`), Tailwind patterns, API response shapes.
- **English** — user-facing strings, comments, and docs should be in English unless the change is explicitly for i18n.
- **LLM calls** — use `chatJSON()` for structured output; handle parse failures gracefully (see `analyzeSlice` / `analyzeSliceBatch`).
- **Storage** — persist through `getStorage()`; do not hard-code paths outside the storage drivers.
- **Secrets** — never log or commit API keys, `.env.local`, or user novel content from `.data/` unless anonymized fixtures.

## Testing before you submit

Run these from the project root:

```bash
npm run typecheck   # TypeScript
npm run lint        # ESLint (Next.js)
npm run build       # Production build
```

**Manual smoke test (mock mode)**

```bash
LLM_PROVIDER=mock npm run dev
```

1. Paste any text (or a short paragraph) and click **Run tomography**.
2. Confirm meta scan completes and the slice progress bar advances.
3. Drag the slice axis — event/actor circles should appear, grow, and some should vanish when `end=true`.
4. Toggle **Events** / **Actors** and verify labels truncate without overlap; click a label to see the full name.

If your change touches a real LLM provider, note the provider and model you tested in the PR description.

## Pull requests

A good PR includes:

- **What** changed and **why**
- **How to test** (steps or commands)
- **Screenshots or recordings** for UI/visualization changes
- **Config notes** if new env vars were added (update `.env.example`)

Keep PRs reasonably sized. Split large work into smaller, reviewable pieces when possible.

We may request edits before merge. Once approved, a maintainer will merge your PR.

## Reporting issues

When filing a bug report, please include:

- **Environment** — OS, Node version, `LLM_PROVIDER`, `STORAGE_DRIVER`
- **Steps to reproduce**
- **Expected vs actual behavior**
- **Logs or error messages** (redact API keys)
- **Screenshots** for UI issues

For feature requests, describe the use case and how it fits the tomography workflow.

---

Questions? Open an issue or start a discussion in your PR. Happy hacking!
