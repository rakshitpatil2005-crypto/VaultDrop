import { Readable } from "node:stream";
import { config } from "./config";

export interface StoredObject {
  buffer: Buffer;
  contentType: string;
  size: number;
}

export interface UploadTicket {
  fileKey: string;
  mode: "signed" | "direct";
  uploadUrl?: string;
  method?: string;
}

export interface StorageProvider {
  mode: "signed" | "direct";
  createUpload(fileName: string, contentType: string): Promise<UploadTicket>;
  saveDirect(fileKey: string, buffer: Buffer, contentType: string): Promise<void>;
  getObject(fileKey: string): Promise<StoredObject | null>;
  deleteObject(fileKey: string): Promise<void>;
  /** Short-lived URL to fetch the object (signed), or a memory marker in direct mode. */
  getDownloadUrl(fileKey: string, expiresSec: number): Promise<string>;
  /** Marker the app uses to know it should stream in-memory bytes itself. */
  isMemoryUrl?(url: string): boolean;
}

const MEMORY_PREFIX = "memory://";

class MemoryStorage implements StorageProvider {
  mode = "direct" as const;
  private store = new Map<string, { buffer: Buffer; contentType: string }>();

  async createUpload(_fileName: string, _contentType: string) {
    const fileKey = `mem_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
    return { fileKey, mode: "direct" as const };
  }

  async saveDirect(fileKey: string, buffer: Buffer, contentType: string) {
    this.store.set(fileKey, { buffer, contentType });
  }

  async getObject(fileKey: string) {
    const o = this.store.get(fileKey);
    if (!o) return null;
    return { buffer: o.buffer, contentType: o.contentType, size: o.buffer.length };
  }

  async deleteObject(fileKey: string) {
    this.store.delete(fileKey);
  }

  /** Clear all stored objects (used by tests). */
  reset() {
    this.store.clear();
  }

  async getDownloadUrl(fileKey: string) {
    return `${MEMORY_PREFIX}${fileKey}`;
  }

  isMemoryUrl(url: string) {
    return url.startsWith(MEMORY_PREFIX);
  }

  /** Internal: resolve a memory marker back to the key. */
  keyFromUrl(url: string) {
    return url.startsWith(MEMORY_PREFIX) ? url.slice(MEMORY_PREFIX.length) : url;
  }
}

class SupabaseStorage implements StorageProvider {
  mode = "signed" as const;
  private client: import("@supabase/supabase-js").SupabaseClient;

  constructor() {
    // Lazy import keeps @supabase/supabase-js out of the bundle path for mock mode.
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const { createClient } = require("@supabase/supabase-js") as typeof import("@supabase/supabase-js");
    this.client = createClient(config.SUPABASE_URL!, config.SUPABASE_SERVICE_ROLE_KEY!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }

  async createUpload(_fileName: string, _contentType: string) {
    const fileKey = `files/${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
    const res = await this.client.storage
      .from(config.SUPABASE_STORAGE_BUCKET)
      .createSignedUploadUrl(fileKey);
    if (res.error || !res.data) {
      throw new Error(`Storage upload URL failed: ${res.error?.message ?? "unknown"}`);
    }
    return { fileKey, mode: "signed" as const, uploadUrl: res.data.signedUrl, method: "PUT" };
  }

  async saveDirect(): Promise<void> {
    throw new Error("Direct upload is not supported in signed (Supabase) mode.");
  }

  async getObject(fileKey: string) {
    const res = await this.client.storage.from(config.SUPABASE_STORAGE_BUCKET).download(fileKey);
    if (res.error || !res.data) return null;
    const buf = Buffer.from(await res.data.arrayBuffer());
    return { buffer: buf, contentType: res.data.type || "application/octet-stream", size: buf.length };
  }

  async deleteObject(fileKey: string) {
    await this.client.storage.from(config.SUPABASE_STORAGE_BUCKET).remove([fileKey]);
  }

  async getDownloadUrl(fileKey: string, expiresSec: number) {
    const res = await this.client.storage
      .from(config.SUPABASE_STORAGE_BUCKET)
      .createSignedUrl(fileKey, expiresSec);
    if (res.error || !res.data) {
      throw new Error(`Signed download URL failed: ${res.error?.message ?? "unknown"}`);
    }
    return res.data.signedUrl;
  }
}

let storageSingleton: StorageProvider | null = null;

export function getStorage(): StorageProvider {
  if (storageSingleton) return storageSingleton;
  storageSingleton = config.mode === "supabase" ? new SupabaseStorage() : new MemoryStorage();
  return storageSingleton;
}

export function getMemoryStorage(): MemoryStorage | null {
  const s = getStorage();
  return s instanceof MemoryStorage ? s : null;
}

export { MEMORY_PREFIX, Readable };
