import { NextResponse } from "next/server";
import { getStorage } from "@/lib/storage";
import { analyzeSlice, sliceText } from "@/lib/tomography";

export const runtime = "nodejs";
export const maxDuration = 300;

/**
 * POST /api/slice
 * body: { novel_id: string, slice_no: number }
 * Process a single slice and persist its event_llm / actor_llm.
 * (For bulk processing prefer POST /api/slices with batching + concurrency.)
 */
export async function POST(req: Request) {
  try {
    const body = await req.json();
    const novelId: string = body.novel_id?.toString();
    const sliceNo: number = Number(body.slice_no);

    if (!novelId || Number.isNaN(sliceNo)) {
      return NextResponse.json(
        { error: "missing novel_id or slice_no" },
        { status: 400 }
      );
    }

    const storage = getStorage();
    const meta = await storage.loadMeta(novelId);
    if (!meta) {
      return NextResponse.json({ error: "novel not found" }, { status: 404 });
    }

    // Already processed -> return directly to avoid a redundant LLM call
    const existing = await storage.loadSlice(novelId, sliceNo);
    if (existing) {
      return NextResponse.json({ slice: existing, cached: true });
    }

    const text = (await storage.loadRawText(novelId)) || "";
    const slices = sliceText(text, meta.slice_length);
    const content = slices[sliceNo] ?? "";

    const slice = await analyzeSlice(meta, sliceNo, content);
    // Don't cache degraded (parse-failed) empty slices, so they can be retried later.
    if (!slice.degraded) {
      await storage.saveSlice(novelId, slice);
    }

    return NextResponse.json({ slice, cached: false, degraded: !!slice.degraded });
  } catch (err) {
    const message = err instanceof Error ? err.message : "slice failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
