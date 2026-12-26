import type {
  ActivityLog,
  ActivityType,
  FileRecord,
  ID,
  ShareLink,
  User,
} from "./types";
import { config } from "./config";

export interface ListOpts {
  search?: string;
  type?: string; // mime prefix, e.g. "image"
  page?: number; // 1-based
  pageSize?: number;
  sort?: "newest" | "oldest" | "name" | "size";
}

export interface DailyPoint {
  date: string; // YYYY-MM-DD
  count: number;
}

export interface Stats {
  storageUsedBytes: number;
  storageLimitBytes: number;
  fileCount: number;
  activeLinks: number;
  totalDownloads: number;
  uploadsByDay: DailyPoint[];
  downloadsByDay: DailyPoint[];
  byType: { type: string; count: number; bytes: number }[];
}

export interface Repo {
  // users
  createUser(input: { email: string; passwordHash: string; displayName: string | null }): Promise<User>;
  getUserById(id: ID): Promise<User | null>;
  getUserByEmail(email: string): Promise<User | null>;
  updateUser(id: ID, patch: Partial<User>): Promise<User>;
  recordWrongPassword(id: ID): Promise<{ user: User; locked: boolean }>;
  resetWrongPassword(id: ID): Promise<void>;

  // files
  createFile(input: {
    ownerId: ID;
    fileName: string;
    sizeBytes: number;
    mimeType: string;
    storageKey: string;
  }): Promise<FileRecord>;
  getFile(id: ID): Promise<FileRecord | null>;
  getFileByStorageKey(storageKey: string): Promise<FileRecord | null>;
  listFiles(ownerId: ID, opts: ListOpts): Promise<{ items: FileRecord[]; total: number }>;
  softDeleteFile(id: ID): Promise<void>;
  addStorageBytes(ownerId: ID, delta: number): Promise<void>;
  getStorageUsed(ownerId: ID): Promise<number>;

  // links
  createLink(input: {
    ownerId: ID;
    fileId: ID;
    tokenHash: string;
    passwordHash: string | null;
    expiresAt: number;
    maxDownloads: number | null;
    oneTime: boolean;
    fileName: string;
    fileSize: number;
    fileType: string;
    storageKey: string;
  }): Promise<ShareLink>;
  getLinkByTokenHash(tokenHash: string): Promise<ShareLink | null>;
  listLinks(ownerId: ID, opts: ListOpts): Promise<{ items: ShareLink[]; total: number }>;
  /** Atomically bump the download counter. Returns null if it would exceed limits. */
  incrementDownload(linkId: ID): Promise<ShareLink | null>;
  revokeLink(linkId: ID): Promise<void>;
  extendLink(linkId: ID, expiresAt: number): Promise<ShareLink>;
  countLinksForFile(fileId: ID): Promise<number>;
  lastDownloadAtForFile(fileId: ID): Promise<number | null>;

  // activity
  addActivity(input: {
    ownerId: ID;
    type: ActivityType;
    detail: string;
    meta?: Record<string, unknown> | null;
  }): Promise<void>;
  listActivity(ownerId: ID, opts: ListOpts): Promise<{ items: ActivityLog[]; total: number }>;

  // maintenance
  deleteExpired(): Promise<{ fileIds: ID[]; linksRemoved: number; storageKeys: string[] }>;
  stats(ownerId: ID): Promise<Stats>;
}

let repoSingleton: Repo | null = null;

/** Returns the active repository. Mock (in-memory) by default, Supabase when configured. */
export function getRepo(): Repo {
  if (repoSingleton) return repoSingleton;
  if (config.mode === "supabase") {
    // Lazy require so the generated Prisma client is only needed in this mode.
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const { PrismaRepo } = require("./repo-prisma") as typeof import("./repo-prisma");
    repoSingleton = new PrismaRepo();
  } else {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const { MemoryRepo } = require("./repo-memory") as typeof import("./repo-memory");
    repoSingleton = new MemoryRepo();
  }
  return repoSingleton;
}

/** Override the repo (used by tests). */
export function setRepoForTesting(repo: Repo | null): void {
  repoSingleton = repo;
}
