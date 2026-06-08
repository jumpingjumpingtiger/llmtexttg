import { NextResponse } from "next/server";
import { getStorage } from "@/lib/storage";

export const runtime = "nodejs";

/** GET /api/tomography/:novelId/meta — read novel metadata */
export async function GET(
  _req: Request,
  { params }: { params: { novelId: string } }
) {
  const meta = await getStorage().loadMeta(params.novelId);
  if (!meta) {
    return NextResponse.json({ error: "novel not found" }, { status: 404 });
  }
  return NextResponse.json({ meta });
}
