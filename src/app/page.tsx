"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import TomographyDashboard from "@/components/TomographyDashboard";
import type { NovelMeta, SliceLLM } from "@/lib/types";
import type { NovelSummary } from "@/lib/storage/types";

type Phase = "idle" | "scanning" | "slicing" | "ready";

// How many slices to request per round trip. The server batches these into
// token-efficient LLM calls and runs several in parallel.
const WINDOW = 24;

export default function Home() {
  const [text, setText] = useState("");
  const [title, setTitle] = useState("");
  const [sliceLength, setSliceLength] = useState(800);

  const [phase, setPhase] = useState<Phase>("idle");
  const [meta, setMeta] = useState<NovelMeta | null>(null);
  const [slices, setSlices] = useState<SliceLLM[]>([]);
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [provider, setProvider] = useState<string>("");
  const [error, setError] = useState<string | null>(null);
  const [novels, setNovels] = useState<NovelSummary[]>([]);
  const fileRef = useRef<HTMLInputElement>(null);

  const refreshNovels = useCallback(async () => {
    try {
      const res = await fetch("/api/novels");
      const data = await res.json();
      setNovels(data.novels || []);
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    refreshNovels();
  }, [refreshNovels]);

  const onPickFile = async (file: File) => {
    const content = await file.text();
    setText(content);
    if (!title) setTitle(file.name.replace(/\.[^.]+$/, ""));
  };

  const handleScan = async () => {
    setError(null);
    if (!text.trim()) {
      setError("Please paste the novel text or upload a file first.");
      return;
    }
    setPhase("scanning");
    setSlices([]);
    setMeta(null);
    try {
      const res = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, title, sliceLength }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Meta scan failed");

      const m: NovelMeta = data.meta;
      setMeta(m);
      setProvider(data.llm);
      await processSlices(m);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Scan failed");
      setPhase("idle");
    }
  };

  // Process all slices in windows; each window is one batched+concurrent request.
  const processSlices = async (m: NovelMeta) => {
    setPhase("slicing");
    setProgress({ done: 0, total: m.total_slices });
    const collected: SliceLLM[] = [];
    for (let from = 0; from < m.total_slices; from += WINDOW) {
      const to = Math.min(m.total_slices - 1, from + WINDOW - 1);
      const res = await fetch("/api/slices", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ novel_id: m.novel_id, from, to }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `Slices ${from}-${to} failed`);
      collected.push(...(data.slices as SliceLLM[]));
      setSlices([...collected]);
      setProgress({ done: to + 1, total: m.total_slices });
    }
    setPhase("ready");
    refreshNovels();
  };

  const loadExisting = async (novelId: string) => {
    setError(null);
    setPhase("scanning");
    try {
      const mRes = await fetch(`/api/tomography/${novelId}/meta`);
      const mData = await mRes.json();
      if (!mRes.ok) throw new Error(mData.error || "Load failed");
      const m: NovelMeta = mData.meta;
      setMeta(m);
      const sRes = await fetch(
        `/api/tomography/${novelId}/slices?from=0&to=${m.total_slices - 1}`
      );
      const sData = await sRes.json();
      setSlices(sData.slices || []);
      setProgress({ done: m.total_slices, total: m.total_slices });
      setPhase("ready");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Load failed");
      setPhase("idle");
    }
  };

  const busy = phase === "scanning" || phase === "slicing";

  return (
    <main className="mx-auto max-w-[1400px] px-6 py-8">
      <header className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight text-ink">
          Novel Tomography <span className="text-accent">llmtt</span>
        </h1>
        <p className="mt-1 text-sm text-muted">
          LLM-based text tomography · upload a novel and scrub through slices to watch event circles grow and vanish.
        </p>
      </header>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[380px_1fr]">
        {/* Input panel */}
        <section className="space-y-4 rounded-xl border border-borderc bg-surface p-5">
          <div>
            <label className="mb-1 block text-xs text-muted">Title (optional)</label>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Inferred from content"
              className="w-full rounded-lg border border-borderc bg-surface2 px-3 py-2 text-sm text-ink outline-none focus:border-accent"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs text-muted">
              Slice length N (chars): {sliceLength}
            </label>
            <input
              type="range"
              min={200}
              max={2000}
              step={100}
              value={sliceLength}
              onChange={(e) => setSliceLength(Number(e.target.value))}
              className="w-full"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs text-muted">Novel text</label>
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Paste the full novel or story text here…"
              rows={10}
              className="w-full resize-y rounded-lg border border-borderc bg-surface2 px-3 py-2 text-sm leading-relaxed text-ink outline-none focus:border-accent"
            />
            <div className="mt-1 text-right text-[11px] text-muted">
              {text.length} chars
            </div>
          </div>

          <div className="flex gap-2">
            <input
              ref={fileRef}
              type="file"
              accept=".txt,.md,text/plain"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) onPickFile(f);
              }}
            />
            <button
              onClick={() => fileRef.current?.click()}
              className="flex-1 rounded-lg border border-borderc bg-surface2 px-3 py-2 text-sm text-ink hover:border-accent"
            >
              📄 Upload file
            </button>
            <button
              onClick={handleScan}
              disabled={busy}
              className="flex-[2] rounded-lg bg-accent px-3 py-2 text-sm font-semibold text-white hover:bg-slate-600 disabled:opacity-50"
            >
              {phase === "scanning"
                ? "Scanning…"
                : phase === "slicing"
                ? `Slicing ${progress.done}/${progress.total}`
                : "🔬 Run tomography"}
            </button>
          </div>

          {busy && (
            <div className="h-2 w-full overflow-hidden rounded-full bg-surface2">
              <div
                className="h-full bg-accent transition-all"
                style={{
                  width:
                    progress.total > 0
                      ? `${(progress.done / progress.total) * 100}%`
                      : "15%",
                }}
              />
            </div>
          )}

          {error && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
              {error}
            </div>
          )}

          {provider && (
            <div className="text-[11px] text-muted">
              LLM provider:{" "}
              <span className="text-accent">{provider}</span>
              {provider === "mock" && " (no key configured, using built-in demo data)"}
            </div>
          )}

          {/* Scan history */}
          {novels.length > 0 && (
            <div className="border-t border-borderc pt-3">
              <div className="mb-2 text-xs text-muted">Scan history</div>
              <ul className="space-y-1">
                {novels.map((n) => (
                  <li key={n.novel_id}>
                    <button
                      onClick={() => loadExisting(n.novel_id)}
                      disabled={busy}
                      className="w-full truncate rounded px-2 py-1 text-left text-xs text-ink hover:bg-surface2 disabled:opacity-50"
                    >
                      {n.title} ({n.total_slices} slices)
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>

        {/* Dashboard */}
        <section className="rounded-xl border border-borderc bg-surface p-5">
          {meta && phase === "ready" ? (
            <>
              <div className="mb-4 flex flex-wrap items-center gap-x-6 gap-y-1 text-xs text-muted">
                <span className="text-base font-semibold text-ink">
                  {meta.title}
                </span>
                <span>Time nodes {meta.time_axis.length}</span>
                <span>Locations {meta.position_axis.length}</span>
                <span>Actors {meta.actor_meta.length}</span>
                <span>Events {meta.event_meta.length}</span>
                <span>Slices {meta.total_slices}</span>
                <span>{meta.char_count} chars</span>
              </div>
              <TomographyDashboard meta={meta} slices={slices} />
            </>
          ) : (
            <div className="flex h-[480px] flex-col items-center justify-center text-center text-muted">
              <div className="text-5xl">🩻</div>
              <p className="mt-4 max-w-sm text-sm leading-relaxed">
                {busy
                  ? "Generating tomography data, please wait…"
                  : "Paste a novel and click “Run tomography” to generate the llmtt map. The horizontal axis is time, the vertical axis is location; drag the slice axis to watch each event circle appear, grow, and disappear."}
              </p>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
