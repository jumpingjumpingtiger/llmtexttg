import { NextResponse } from "next/server";
import { getStorage } from "@/lib/storage";
import {
  SLICE_BATCH_SIZE,
  SLICE_CONCURRENCY,
  analyzeSliceBatch,
  chunk,
  runWithConcurrency,
  sliceText,
} from "@/lib/tomography";
import type { SliceLLM } from "@/lib/types";
import type { SlicePromptItem } from "@/lib/llm/prompts";

export const runtime = "nodejs";
export const maxDuration = 300;

/**
 * POST /api/slices
 * body: { novel_id: string, from: number, to: number }
 *
 * Processes slices [from, to] (inclusive). Already-cached slices are reused;
 * the rest are packed into batches (LLM_SLICE_BATCH per call) and several
 * batches run in parallel (LLM_CONCURRENCY). Returns every slice in the range.
 */
export async function POST(req: Request) {
  try {
    const body = await req.json();
    const novelId: string = body.novel_id?.toString();
    if (!novelId) {
      return NextResponse.json({ error: "missing novel_id" }, { status: 400 });
    }

    const storage = getStorage();
    const meta = await storage.loadMeta(novelId);
    if (!meta) {
      return NextResponse.json({ error: "novel not found" }, { status: 404 });
    }

    const from = Math.max(0, Number(body.from ?? 0));
    const to = Math.min(meta.total_slices - 1, Number(body.to ?? meta.total_slices - 1));
    if (Number.isNaN(from) || Number.isNaN(to) || to < from) {
      return NextResponse.json({ error: "invalid range" }, { status: 400 });
    }

    const text = (await storage.loadRawText(novelId)) || "";
    const allText = sliceText(text, meta.slice_length);

    const result: SliceLLM[] = [];
    const toProcess: SlicePromptItem[] = [];

    for (let n = from; n <= to; n++) {
      const cached = await storage.loadSlice(novelId, n);
      if (cached) {
        result.push(cached);
      } else {
        toProcess.push({ slice_no: n, text: allText[n] ?? "" });
      }
    }

    // Batch the un-cached slices and run batches concurrently.
    const batches = chunk(toProcess, SLICE_BATCH_SIZE);
    const processed = await runWithConcurrency(
      batches,
      SLICE_CONCURRENCY,
      (batch) => analyzeSliceBatch(meta, batch)
    );

    for (const group of processed) {
      for (const slice of group) {
        // Don't persist degraded (failed) slices, so they can be retried later.
        if (!slice.degraded) await storage.saveSlice(novelId, slice);
        result.push(slice);
      }
    }

    result.sort((a, b) => a.slice_no - b.slice_no);
    const degraded = result.filter((s) => s.degraded).map((s) => s.slice_no);

    return NextResponse.json({
      from,
      to,
      processed: toProcess.length,
      cached: to - from + 1 - toProcess.length,
      degraded,
      slices: result,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "slices failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
