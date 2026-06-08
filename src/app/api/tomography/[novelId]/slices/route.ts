import { NextResponse } from "next/server";
import { getStorage } from "@/lib/storage";

export const runtime = "nodejs";

/**
 * GET /api/tomography/:novelId/slices?from=m&to=n
 * Read slice_llm data for slices m..n (inclusive).
 */
export async function GET(
  req: Request,
  { params }: { params: { novelId: string } }
) {
  const { searchParams } = new URL(req.url);
  const from = Math.max(0, Number(searchParams.get("from") ?? 0));
  const to = Math.max(from, Number(searchParams.get("to") ?? from));

  const slices = await getStorage().loadSliceRange(params.novelId, from, to);
  return NextResponse.json({ from, to, slices });
}
