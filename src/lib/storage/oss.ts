import type { NovelMeta, SliceLLM } from "@/lib/types";
import type { NovelSummary, StorageDriver } from "./types";

// ---------------------------------------------------------------------------
// Alibaba Cloud OSS storage driver (optional).
// Depends on `ali-oss` (install on demand: npm i ali-oss). Enabled when STORAGE_DRIVER=oss.
// Loaded via runtime require so a missing dependency doesn't break build/typecheck.
// ---------------------------------------------------------------------------

interface OSSClientLike {
  put(name: string, buf: Buffer): Promise<unknown>;
  get(name: string): Promise<{ content: Buffer }>;
  list(
    query: { prefix: string; delimiter?: string; "max-keys"?: number },
    opts?: unknown
  ): Promise<{ prefixes?: string[]; objects?: { name: string }[] }>;
}

function loadOSS(): OSSClientLike {
  // Runtime load; TS does not resolve this (avoids errors when the package is absent)
  const requireFn = eval("require") as NodeRequire;
  const OSS = requireFn("ali-oss");
  return new OSS({
    region: process.env.OSS_REGION,
    accessKeyId: process.env.OSS_ACCESS_KEY_ID,
    accessKeySecret: process.env.OSS_ACCESS_KEY_SECRET,
    bucket: process.env.OSS_BUCKET,
  });
}

export class OssStorage implements StorageDriver {
  private client: OSSClientLike;
  private prefix: string;

  constructor() {
    this.client = loadOSS();
    this.prefix = process.env.OSS_PREFIX || "llmtt";
  }

  private key(...parts: string[]) {
    return [this.prefix, ...parts].join("/");
  }

  private async putJSON(key: string, value: unknown) {
    await this.client.put(key, Buffer.from(JSON.stringify(value), "utf8"));
  }

  private async getJSON<T>(key: string): Promise<T | null> {
    try {
      const r = await this.client.get(key);
      return JSON.parse(r.content.toString("utf8")) as T;
    } catch {
      return null;
    }
  }

  async saveMeta(meta: NovelMeta): Promise<void> {
    await this.putJSON(this.key(meta.novel_id, "meta.json"), meta);
  }
  async loadMeta(novelId: string): Promise<NovelMeta | null> {
    return this.getJSON<NovelMeta>(this.key(novelId, "meta.json"));
  }

  async saveRawText(novelId: string, text: string): Promise<void> {
    await this.client.put(this.key(novelId, "raw.txt"), Buffer.from(text, "utf8"));
  }
  async loadRawText(novelId: string): Promise<string | null> {
    try {
      const r = await this.client.get(this.key(novelId, "raw.txt"));
      return r.content.toString("utf8");
    } catch {
      return null;
    }
  }

  async saveSlice(novelId: string, slice: SliceLLM): Promise<void> {
    await this.putJSON(this.key(novelId, "slices", `${slice.slice_no}.json`), slice);
  }
  async loadSlice(novelId: string, sliceNo: number): Promise<SliceLLM | null> {
    return this.getJSON<SliceLLM>(this.key(novelId, "slices", `${sliceNo}.json`));
  }

  async loadSliceRange(
    novelId: string,
    from: number,
    to: number
  ): Promise<SliceLLM[]> {
    const tasks: Promise<SliceLLM | null>[] = [];
    for (let n = from; n <= to; n++) tasks.push(this.loadSlice(novelId, n));
    return (await Promise.all(tasks)).filter((s): s is SliceLLM => !!s);
  }

  async listNovels(): Promise<NovelSummary[]> {
    const res = await this.client.list(
      { prefix: `${this.prefix}/`, delimiter: "/", "max-keys": 1000 },
      {}
    );
    const out: NovelSummary[] = [];
    for (const p of res.prefixes || []) {
      const id = p.replace(`${this.prefix}/`, "").replace(/\/$/, "");
      const meta = await this.loadMeta(id);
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
  }
}
