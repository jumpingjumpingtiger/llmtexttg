"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { NovelMeta, SliceLLM } from "@/lib/types";
import { PALETTE, computeCircles, type Mode } from "@/lib/visual";

interface Props {
  meta: NovelMeta;
  slices: SliceLLM[];
}

const MARGIN_LEFT = 160;
const MARGIN_TOP = 72;
const MIN_CELL = 120;

/** Truncate a label to a max length, adding an ellipsis. */
function truncate(s: string, max: number): string {
  return s.length > max ? `${s.slice(0, max - 1)}…` : s;
}

interface Selected {
  kind: "time" | "position" | "circle";
  title: string;
  detail?: string;
}

export default function TomographyDashboard({ meta, slices }: Props) {
  const total = Math.max(1, meta.total_slices);
  const [sliceIdx, setSliceIdx] = useState(total - 1);
  const [mode, setMode] = useState<Mode>("event");
  const [playing, setPlaying] = useState(false);
  const [hover, setHover] = useState<string | null>(null);
  const [selected, setSelected] = useState<Selected | null>(null);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  const cols = Math.max(1, meta.time_axis.length);
  const rows = Math.max(1, meta.position_axis.length);

  const cellW = MIN_CELL;
  const cellH = MIN_CELL;
  const width = MARGIN_LEFT + cols * cellW + 40;
  const height = MARGIN_TOP + rows * cellH + 40;

  // Max characters that comfortably fit a label given the available width.
  const timeLabelMax = Math.max(6, Math.floor(cellW / 8));
  const posLabelMax = Math.max(6, Math.floor((MARGIN_LEFT - 24) / 8));

  const circles = useMemo(
    () => computeCircles(meta, slices, sliceIdx, mode),
    [meta, slices, sliceIdx, mode]
  );

  // Radius scaling: largest circle ~0.42 of the cell, never below 6.
  const radiusFor = useMemo(() => {
    const maxS = Math.max(1, ...circles.map((c) => c.s));
    const maxR = 0.42 * Math.min(cellW, cellH);
    const k = maxR / Math.sqrt(maxS);
    return (s: number) => Math.max(6, k * Math.sqrt(s));
  }, [circles, cellW, cellH]);

  useEffect(() => {
    if (!playing) {
      if (timer.current) clearInterval(timer.current);
      return;
    }
    timer.current = setInterval(() => {
      setSliceIdx((i) => {
        if (i >= total - 1) {
          setPlaying(false);
          return i;
        }
        return i + 1;
      });
    }, 600);
    return () => {
      if (timer.current) clearInterval(timer.current);
    };
  }, [playing, total]);

  const pct = total > 1 ? Math.round((sliceIdx / (total - 1)) * 100) : 100;
  const current = slices.find((s) => s.slice_no === sliceIdx);

  const cx = (timeNo: number, fx: number) =>
    MARGIN_LEFT + timeNo * cellW + fx * cellW;
  const cy = (posNo: number, fy: number) =>
    MARGIN_TOP + posNo * cellH + fy * cellH;

  return (
    <div className="flex gap-6">
      {/* Slice axis (slider) */}
      <div className="flex w-44 shrink-0 flex-col items-center gap-3 rounded-xl border border-borderc bg-surface2 p-4">
        <div className="text-xs text-muted">Slice axis</div>
        <div className="text-3xl font-bold text-accent">{pct}%</div>
        <div className="text-xs text-muted">
          slice {sliceIdx} / {total - 1}
        </div>
        <div className="flex h-72 items-center">
          <input
            type="range"
            min={0}
            max={total - 1}
            value={sliceIdx}
            onChange={(e) => setSliceIdx(Number(e.target.value))}
            className="slice-range"
            style={{ transform: "rotate(90deg)" }}
            aria-label="Slice progress"
          />
        </div>
        <button
          onClick={() => {
            if (sliceIdx >= total - 1) setSliceIdx(0);
            setPlaying((p) => !p);
          }}
          className="w-full rounded-lg border border-borderc bg-surface px-3 py-2 text-sm text-accent hover:bg-surface2"
        >
          {playing ? "⏸ Pause" : "▶ Play"}
        </button>
        <div className="mt-2 flex w-full gap-1 rounded-lg border border-borderc bg-surface p-1 text-xs">
          <button
            onClick={() => setMode("event")}
            className={`flex-1 rounded px-2 py-1 ${
              mode === "event" ? "bg-accent text-white" : "text-muted"
            }`}
          >
            Events
          </button>
          <button
            onClick={() => setMode("actor")}
            className={`flex-1 rounded px-2 py-1 ${
              mode === "actor" ? "bg-accent text-white" : "text-muted"
            }`}
          >
            Actors
          </button>
        </div>
        <div className="mt-2 w-full text-[11px] leading-relaxed text-muted">
          Visible circles: {circles.length}
          <br />
          Mode: {mode === "event" ? "Event tomography" : "Actor tomography"}
        </div>
      </div>

      {/* Tomography chart */}
      <div className="min-w-0 flex-1 overflow-auto rounded-xl border border-borderc bg-surface p-2">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          width={width}
          height={height}
          className="max-w-none"
        >
          {/* Background grid */}
          {Array.from({ length: rows }).map((_, r) =>
            Array.from({ length: cols }).map((_, c) => (
              <rect
                key={`cell-${r}-${c}`}
                x={MARGIN_LEFT + c * cellW}
                y={MARGIN_TOP + r * cellH}
                width={cellW}
                height={cellH}
                fill={(r + c) % 2 === 0 ? "#ffffff" : "#f4f6f9"}
                stroke="#e2e8f0"
                strokeWidth={1}
              />
            ))
          )}

          {/* Horizontal axis: time */}
          {meta.time_axis.map((t) => {
            const label = `${t.time_no}·${t.time_name}`;
            return (
              <text
                key={`t-${t.time_no}`}
                x={MARGIN_LEFT + t.time_no * cellW + cellW / 2}
                y={MARGIN_TOP - 22}
                textAnchor="middle"
                fontSize={12}
                fill="#334155"
                style={{ cursor: "pointer" }}
                onClick={() =>
                  setSelected({
                    kind: "time",
                    title: `Time #${t.time_no}`,
                    detail: t.time_name,
                  })
                }
              >
                <title>{label}</title>
                {truncate(label, timeLabelMax)}
              </text>
            );
          })}
          <text x={MARGIN_LEFT} y={26} fontSize={13} fill="#64748b">
            ⟶ time axis (time_axis)
          </text>

          {/* Vertical axis: location */}
          {meta.position_axis.map((p) => {
            const label = `${p.position_no}·${p.position_name}`;
            return (
              <text
                key={`p-${p.position_no}`}
                x={MARGIN_LEFT - 12}
                y={MARGIN_TOP + p.position_no * cellH + cellH / 2}
                textAnchor="end"
                dominantBaseline="middle"
                fontSize={12}
                fill="#334155"
                style={{ cursor: "pointer" }}
                onClick={() =>
                  setSelected({
                    kind: "position",
                    title: `Location #${p.position_no}`,
                    detail: p.position_name,
                  })
                }
              >
                <title>{label}</title>
                {truncate(label, posLabelMax)}
              </text>
            );
          })}
          <text x={20} y={MARGIN_TOP - 10} fontSize={13} fill="#64748b">
            ⟱ location axis
          </text>

          {/* Event / actor circles */}
          {circles.map((c) => {
            const r = radiusFor(c.s);
            const x = cx(c.time_no, c.p.fx);
            const y = cy(c.position_no, c.p.fy);
            const color = PALETTE[c.colorIndex];
            const key = `${c.event_no}`;
            const isHover = hover === key;
            // Roughly how many chars fit inside the circle.
            const labelMax = Math.max(2, Math.floor(r / 4));
            return (
              <g
                key={key}
                onMouseEnter={() => setHover(key)}
                onMouseLeave={() => setHover(null)}
                onClick={() =>
                  setSelected({
                    kind: "circle",
                    title: c.event_name,
                    detail: `${c.s} chars · time #${c.time_no} · loc #${c.position_no}`,
                  })
                }
                style={{ cursor: "pointer" }}
              >
                <title>{`${c.event_name} (${c.s} chars)`}</title>
                <circle
                  cx={x}
                  cy={y}
                  r={r}
                  fill={color}
                  fillOpacity={isHover ? 0.5 : 0.28}
                  stroke={color}
                  strokeWidth={isHover ? 2.5 : 1.5}
                  style={{ transition: "r 0.4s ease, fill-opacity 0.2s ease" }}
                />
                <text
                  x={x}
                  y={y}
                  textAnchor="middle"
                  dominantBaseline="middle"
                  fontSize={11}
                  fill="#1f2937"
                  style={{ pointerEvents: "none" }}
                >
                  {truncate(c.event_name, labelMax)}
                </text>
                {isHover && (
                  <text
                    x={x}
                    y={y + r + 12}
                    textAnchor="middle"
                    fontSize={10}
                    fill={color}
                    style={{ pointerEvents: "none" }}
                  >
                    {c.s} chars
                  </text>
                )}
              </g>
            );
          })}
        </svg>

        {/* Selection detail (full name on click) */}
        {selected && (
          <div className="mt-2 flex items-start justify-between rounded-lg border border-borderc bg-surface2 px-3 py-2 text-xs">
            <div>
              <span className="font-semibold text-ink">{selected.title}</span>
              {selected.detail ? (
                <span className="ml-2 text-muted">{selected.detail}</span>
              ) : null}
            </div>
            <button
              onClick={() => setSelected(null)}
              className="ml-3 text-muted hover:text-ink"
              aria-label="Close"
            >
              ✕
            </button>
          </div>
        )}

        {/* Current slice info */}
        <div className="mt-2 rounded-lg border border-borderc bg-surface2 px-3 py-2 text-xs text-muted">
          <span className="text-accent">Current slice #{sliceIdx}</span>
          {current?.text_preview ? (
            <span className="ml-2">“{current.text_preview}…”</span>
          ) : null}
        </div>
      </div>
    </div>
  );
}
