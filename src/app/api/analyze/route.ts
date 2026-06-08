import { NextResponse } from "next/server";
import { getStorage } from "@/lib/storage";
import { DEFAULT_SLICE_LENGTH, scanMeta } from "@/lib/tomography";
import { resolveProvider } from "@/lib/llm";

export const runtime = "nodejs";
export const maxDuration = 300;

/**
 * POST /api/analyze
 * body: { text: string, title?: string, sliceLength?: number }
 * Meta-scan the novel, persist NovelMeta + raw text, return meta (incl. total_slices).
 */
export async function POST(req: Request) {
  try {
    const body = await req.json();
    const text: string = (body.text || "").toString();
    const title: string | undefined = body.title?.toString();
    const sliceLength: number = Number(body.sliceLength) || DEFAULT_SLICE_LENGTH;

    if (!text.trim()) {
      return NextResponse.json({ error: "missing novel text" }, { status: 400 });
    }

    const meta = await scanMeta(text, title, sliceLength);
    const storage = getStorage();
    await storage.saveRawText(meta.novel_id, text);
    await storage.saveMeta(meta);

    return NextResponse.json({ meta, llm: resolveProvider().provider });
  } catch (err) {
    const message = err instanceof Error ? err.message : "analyze failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
