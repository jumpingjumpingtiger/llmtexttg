import type { NovelMeta, SliceLLM } from "@/lib/types";

export interface NovelSummary {
  novel_id: string;
  title: string;
  created_at: string;
  total_slices: number;
}

/** Unified storage-driver interface, implemented by both local filesystem and OSS. */
export interface StorageDriver {
  saveMeta(meta: NovelMeta): Promise<void>;
  loadMeta(novelId: string): Promise<NovelMeta | null>;

  saveRawText(novelId: string, text: string): Promise<void>;
  loadRawText(novelId: string): Promise<string | null>;

  /** Store each slice as its own small file for efficient range loading */
  saveSlice(novelId: string, slice: SliceLLM): Promise<void>;
  loadSlice(novelId: string, sliceNo: number): Promise<SliceLLM | null>;
  /** Load slices from..to (inclusive) */
  loadSliceRange(novelId: string, from: number, to: number): Promise<SliceLLM[]>;

  listNovels(): Promise<NovelSummary[]>;
}
