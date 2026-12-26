import { randomId } from "./crypto";
import type {
  ActivityLog,
  ActivityType,
  FileRecord,
  ID,
  ShareLink,
  User,
} from "./types";
import type { DailyPoint, ListOpts, Repo, Stats } from "./db";

const STORAGE_LIMIT_BYTES = 2 * 1024 * 1024 * 1024; // 2 GB per account

/** Tiny async mutex so concurrent requests can't both pass a limits check. */
class Mutex {
  private locks = new Map<string, Promise<unknown>>();
  run<T>(key: string, fn: () => Promise<T>): Promise<T> {
    const prev = this.locks.get(key) ?? Promise.resolve();
    let release!: () => void;
    const next = new Promise<void>((r) => (release = r));
    this.locks.set(
      key,
      prev.then(() => next).then(() => release()),
    );
    return prev
      .catch(() => undefined)
      .then(fn)
      .finally(() => {
        release();
        if (this.locks.get(key) === prev.then(() => next).then(() => release())) {
          // best effort cleanup handled below
        }
      });
  }
}

const mutex = new Mutex();

function mimePrefix(mime: string): string {
  return (mime || "").split("/")[0] || "other";
}

function applySort<T extends { createdAt: number; fileName: string }>(
  items: T[],
  sort: ListOpts["sort"],
  sizeKey: keyof T,
): T[] {
  const arr = [...items];
  switch (sort) {
    case "oldest":
      arr.sort((a, b) => a.createdAt - b.createdAt);
      break;
    case "name":
      arr.sort((a, b) => a.fileName.localeCompare(b.fileName));
      break;
    case "size":
      arr.sort((a, b) => Number(b[sizeKey]) - Number(a[sizeKey]));
      break;
    default:
      arr.sort((a, b) => b.createdAt - a.createdAt);
  }
  return arr;
}

function paginate<T>(items: T[], opts: ListOpts): { items: T[]; total: number } {
  const page = Math.max(1, opts.page ?? 1);
  const pageSize = Math.min(100, Math.max(1, opts.pageSize ?? 20));
  const start = (page - 1) * pageSize;
  return { items: items.slice(start, start + pageSize), total: items.length };
}

export class MemoryRepo implements Repo {
  users: User[] = [];
  files: FileRecord[] = [];
  links: ShareLink[] = [];
  activity: ActivityLog[] = [];

  async createUser(input: { email: string; passwordHash: string; displayName: string | null }) {
    const user: User = {
      id: randomId("u_"),
      email: input.email.toLowerCase(),
      passwordHash: input.passwordHash,
      displayName: input.displayName,
      createdAt: Date.now(),
      storageUsedBytes: 0,
      wrongPasswordCount: 0,
      lockedUntil: null,
    };
    this.users.push(user);
    return user;
  }

  async getUserById(id: ID) {
    return this.users.find((u) => u.id === id) ?? null;
  }

  async getUserByEmail(email: string) {
    const e = email.toLowerCase();
    return this.users.find((u) => u.email === e) ?? null;
  }

  async updateUser(id: ID, patch: Partial<User>) {
    const u = this.users.find((x) => x.id === id);
    if (!u) throw new Error("user not found");
    Object.assign(u, patch);
    return u;
  }

  async recordWrongPassword(id: ID) {
    const u = this.users.find((x) => x.id === id);
    if (!u) throw new Error("user not found");
    return mutex.run(`user:${id}`, async () => {
      u.wrongPasswordCount += 1;
      return { user: u, locked: u.lockedUntil != null };
    });
  }

  async resetWrongPassword(id: ID) {
    const u = this.users.find((x) => x.id === id);
    if (u) {
      u.wrongPasswordCount = 0;
      u.lockedUntil = null;
    }
  }

  async createFile(input: {
    ownerId: ID;
    fileName: string;
    sizeBytes: number;
    mimeType: string;
    storageKey: string;
  }) {
    const f: FileRecord = {
      id: randomId("f_"),
      ownerId: input.ownerId,
      fileName: input.fileName,
      sizeBytes: input.sizeBytes,
      mimeType: input.mimeType,
      storageKey: input.storageKey,
      createdAt: Date.now(),
      deletedAt: null,
    };
    this.files.push(f);
    return f;
  }

  async getFile(id: ID) {
    return this.files.find((f) => f.id === id) ?? null;
  }

  async getFileByStorageKey(storageKey: string) {
    return this.files.find((f) => f.storageKey === storageKey) ?? null;
  }

  async listFiles(ownerId: ID, opts: ListOpts) {
    let items = this.files.filter((f) => f.ownerId === ownerId && !f.deletedAt);
    if (opts.search) {
      const s = opts.search.toLowerCase();
      items = items.filter((f) => f.fileName.toLowerCase().includes(s));
    }
    if (opts.type) {
      const t = opts.type.toLowerCase();
      items = items.filter((f) => f.mimeType.toLowerCase().startsWith(t));
    }
    const sorted = applySort(items, opts.sort, "sizeBytes");
    return paginate(sorted, opts);
  }

  async softDeleteFile(id: ID) {
    const f = this.files.find((x) => x.id === id);
    if (f) f.deletedAt = Date.now();
  }

  async addStorageBytes(ownerId: ID, delta: number) {
    const u = this.users.find((x) => x.id === ownerId);
    if (u) u.storageUsedBytes = Math.max(0, u.storageUsedBytes + delta);
  }

  async getStorageUsed(ownerId: ID) {
    const u = this.users.find((x) => x.id === ownerId);
    return u?.storageUsedBytes ?? 0;
  }

  async createLink(input: {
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
  }) {
    const l: ShareLink = {
      id: randomId("l_"),
      ownerId: input.ownerId,
      fileId: input.fileId,
      tokenHash: input.tokenHash,
      passwordHash: input.passwordHash,
      expiresAt: input.expiresAt,
      maxDownloads: input.maxDownloads,
      downloadCount: 0,
      oneTime: input.oneTime,
      revoked: false,
      createdAt: Date.now(),
      fileName: input.fileName,
      fileSize: input.fileSize,
      fileType: input.fileType,
      storageKey: input.storageKey,
    };
    this.links.push(l);
    return l;
  }

  async getLinkByTokenHash(tokenHash: string) {
    return this.links.find((l) => l.tokenHash === tokenHash) ?? null;
  }

  async listLinks(ownerId: ID, opts: ListOpts) {
    let items = this.links.filter((l) => l.ownerId === ownerId);
    if (opts.search) {
      const s = opts.search.toLowerCase();
      items = items.filter((l) => l.fileName.toLowerCase().includes(s));
    }
    if (opts.type) {
      const t = opts.type.toLowerCase();
      items = items.filter((l) => l.fileType.toLowerCase().startsWith(t));
    }
    const sorted = applySort(items, opts.sort, "fileSize");
    return paginate(sorted, opts);
  }

  async incrementDownload(linkId: ID) {
    return mutex.run(`link:${linkId}`, async () => {
      const l = this.links.find((x) => x.id === linkId);
      if (!l) return null;
      if (l.revoked) return null;
      if (l.maxDownloads != null && l.downloadCount >= l.maxDownloads) return null;
      if (l.oneTime && l.downloadCount >= 1) return null;
      l.downloadCount += 1;
      if (l.oneTime) l.revoked = true;
      return l;
    });
  }

  async revokeLink(linkId: ID) {
    const l = this.links.find((x) => x.id === linkId);
    if (l) l.revoked = true;
  }

  async extendLink(linkId: ID, expiresAt: number) {
    const l = this.links.find((x) => x.id === linkId);
    if (!l) throw new Error("link not found");
    if (l.revoked) throw new Error("link revoked");
    l.expiresAt = expiresAt;
    return l;
  }

  async countLinksForFile(fileId: ID) {
    return this.links.filter((l) => l.fileId === fileId).length;
  }

  async lastDownloadAtForFile(fileId: ID) {
    const downloads = this.activity.filter((a) => a.type === "download" && a.meta?.fileId === fileId);
    if (downloads.length === 0) return null;
    return Math.max(...downloads.map((d) => d.at));
  }

  async addActivity(input: {
    ownerId: ID;
    type: ActivityType;
    detail: string;
    meta?: Record<string, unknown> | null;
  }) {
    this.activity.push({
      id: randomId("a_"),
      ownerId: input.ownerId,
      type: input.type,
      detail: input.detail,
      at: Date.now(),
      meta: input.meta ?? null,
    });
  }

  async listActivity(ownerId: ID, opts: ListOpts) {
    let items = this.activity.filter((a) => a.ownerId === ownerId);
    if (opts.search) {
      const s = opts.search.toLowerCase();
      items = items.filter((a) => a.detail.toLowerCase().includes(s) || a.type.includes(s));
    }
    items.sort((a, b) => b.at - a.at);
    return paginate(items, opts);
  }

  async deleteExpired() {
    const now = Date.now();
    const fileIds: ID[] = [];
    const storageKeys: string[] = [];
    let linksRemoved = 0;

    const expiredLinks = this.links.filter((l) => !l.revoked && l.expiresAt <= now);
    for (const l of expiredLinks) {
      l.revoked = true;
      linksRemoved += 1;
    }

    // A file is reclaimable when it has no active links left.
    const activeLinkFileIds = new Set(
      this.links.filter((l) => !l.revoked).map((l) => l.fileId),
    );
    for (const f of this.files) {
      if (f.deletedAt) continue;
      if (!activeLinkFileIds.has(f.id)) {
        f.deletedAt = now;
        fileIds.push(f.id);
        storageKeys.push(f.storageKey);
      }
    }
    return { fileIds, linksRemoved, storageKeys };
  }

  async stats(ownerId: ID): Promise<Stats> {
    const now = Date.now();
    const files = this.files.filter((f) => f.ownerId === ownerId && !f.deletedAt);
    const links = this.links.filter((l) => l.ownerId === ownerId && !l.revoked);
    const activities = this.activity.filter((a) => a.ownerId === ownerId);
    const totalDownloads = this.links
      .filter((l) => l.ownerId === ownerId)
      .reduce((s, l) => s + l.downloadCount, 0);

    const days = 14;
    const buckets: DailyPoint[] = [];
    const dlBuckets: DailyPoint[] = [];
    const dayMs = 86400000;
    for (let i = days - 1; i >= 0; i--) {
      const d = new Date(now - i * dayMs);
      const key = d.toISOString().slice(0, 10);
      buckets.push({ date: key, count: 0 });
      dlBuckets.push({ date: key, count: 0 });
    }
    const upIndex = new Map(buckets.map((b, i) => [b.date, i]));
    for (const a of activities) {
      if (a.type === "upload") {
        const k = new Date(a.at).toISOString().slice(0, 10);
        const idx = upIndex.get(k);
        if (idx != null) buckets[idx].count += 1;
      }
      if (a.type === "download") {
        const k = new Date(a.at).toISOString().slice(0, 10);
        const idx = upIndex.get(k);
        if (idx != null) dlBuckets[idx].count += 1;
      }
    }

    const byTypeMap = new Map<string, { type: string; count: number; bytes: number }>();
    for (const f of files) {
      const p = mimePrefix(f.mimeType);
      const cur = byTypeMap.get(p) ?? { type: p, count: 0, bytes: 0 };
      cur.count += 1;
      cur.bytes += f.sizeBytes;
      byTypeMap.set(p, cur);
    }

    return {
      storageUsedBytes: await this.getStorageUsed(ownerId),
      storageLimitBytes: STORAGE_LIMIT_BYTES,
      fileCount: files.length,
      activeLinks: links.length,
      totalDownloads,
      uploadsByDay: buckets,
      downloadsByDay: dlBuckets,
      byType: [...byTypeMap.values()].sort((a, b) => b.bytes - a.bytes),
    };
  }
}
