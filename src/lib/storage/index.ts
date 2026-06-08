import { LocalStorage } from "./local";
import { OssStorage } from "./oss";
import type { StorageDriver } from "./types";

let cached: StorageDriver | null = null;

/**
 * Get the active storage driver.
 * STORAGE_DRIVER=oss uses OSS; otherwise defaults to the local filesystem (handy for local debugging).
 */
export function getStorage(): StorageDriver {
  if (cached) return cached;
  const driver = (process.env.STORAGE_DRIVER || "local").toLowerCase();
  cached = driver === "oss" ? new OssStorage() : new LocalStorage();
  return cached;
}

export type { StorageDriver, NovelSummary } from "./types";
