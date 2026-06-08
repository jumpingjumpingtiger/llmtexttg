import { NextResponse } from "next/server";
import { getStorage } from "@/lib/storage";

export const runtime = "nodejs";

/** GET /api/novels — list scanned novels */
export async function GET() {
  const novels = await getStorage().listNovels();
  return NextResponse.json({ novels });
}
