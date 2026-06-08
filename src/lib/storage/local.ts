import { promises as fs } from "fs";
import path from "path";
import type { NovelMeta, SliceLLM } from "@/lib/types";
import type { NovelSummary, StorageDriver } from "./types";

// ---------------------------------------------------------------------------
// Local filesystem storage. Layout:
//   <root>/<novelId>/meta.json
//   <root>/<novelId>/raw.txt
//   <root>/<novelId>/slices/<slice_no>.json     (slice_llm -> slice_no -> event_llm)
// ---------------------------------------------------------------------------

export class LocalStorage implements StorageDriver {
  private root: string;

  constructor(root?: string) {
    this.root = root || process.env.LOCAL_DATA_DIR || path.join(process.cwd(), ".data");
  }

  private novelDir(novelId: string) {
    return path.join(this.root, novelId);
  }
  private slicesDir(novelId: string) {
    return path.join(this.novelDir(novelId), "slices");
  }

  private async ensureDir(dir: string) {
    await fs.mkdir(dir, { recursive: true });
  }

  async saveMeta(meta: NovelMeta): Promise<void> {
    await this.ensureDir(this.novelDir(meta.novel_id));
    await fs.writeFile(
      path.join(this.novelDir(meta.novel_id), "meta.json"),
      JSON.stringify(meta, null, 2),
      "utf8"
    );
  }

  async loadMeta(novelId: string): Promise<NovelMeta | null> {
    try {
      const raw = await fs.readFile(
        path.join(this.novelDir(novelId), "meta.json"),
        "utf8"
      );
      return JSON.parse(raw) as NovelMeta;
    } catch {
      return null;
    }
  }

  async saveRawText(novelId: string, text: string): Promise<void> {
    await this.ensureDir(this.novelDir(novelId));
    await fs.writeFile(path.join(this.novelDir(novelId), "raw.txt"), text, "utf8");
  }

  async loadRawText(novelId: string): Promise<string | null> {
    try {
      return await fs.readFile(path.join(this.novelDir(novelId), "raw.txt"), "utf8");
    } catch {
      return null;
    }
  }

  async saveSlice(novelId: string, slice: SliceLLM): Promise<void> {
    await this.ensureDir(this.slicesDir(novelId));
    await fs.writeFile(
      path.join(this.slicesDir(novelId), `${slice.slice_no}.json`),
      JSON.stringify(slice),
      "utf8"
    );
  }

  async loadSlice(novelId: string, sliceNo: number): Promise<SliceLLM | null> {
    try {
      const raw = await fs.readFile(
        path.join(this.slicesDir(novelId), `${sliceNo}.json`),
        "utf8"
      );
      return JSON.parse(raw) as SliceLLM;
    } catch {
      return null;
    }
  }

  async loadSliceRange(
    novelId: string,
    from: number,
    to: number
  ): Promise<SliceLLM[]> {
    const out: SliceLLM[] = [];
    for (let n = from; n <= to; n++) {
      const s = await this.loadSlice(novelId, n);
      if (s) out.push(s);
    }
    return out;
  }

  async listNovels(): Promise<NovelSummary[]> {
    try {
      const ids = await fs.readdir(this.root, { withFileTypes: true });
      const out: NovelSummary[] = [];
      for (const d of ids) {
        if (!d.isDirectory()) continue;
        const meta = await this.loadMeta(d.name);
        if (meta) {
          out.push({
            novel_id: meta.novel_id,
            title: meta.title,
            created_at: meta.created_at,
            total_slices: meta.total_slices,
          });
        }
      }
      return out.sort((a, b) => b.created_at.localeCompare(a.created_at));
    } catch {
      return [];
    }
  }
}
