import type {
  ActivityLog,
  ActivityType,
  FileRecord,
  ID,
  ShareLink,
  User,
} from "./types";
import type { DailyPoint, ListOpts, Repo, Stats } from "./db";

const STORAGE_LIMIT_BYTES = 2 * 1024 * 1024 * 1024;

/**
 * Minimal structural type for the parts of PrismaClient we use. Declared here
 * (rather than imported from @prisma/client) so the code type-checks and builds
 * even before `prisma generate` has produced the generated client. The real
 * client satisfies this at runtime in Supabase mode.
 */
interface PrismaClientLike {
  user: {
    create(args: { data: Record<string, unknown> }): Promise<any>;
    findUnique(args: { where: Record<string, unknown> }): Promise<any>;
    update(args: { where: Record<string, unknown>; data: Record<string, unknown> }): Promise<any>;
    count(args: { where?: Record<string, unknown> }): Promise<number>;
  };
  file: {
    create(args: { data: Record<string, unknown> }): Promise<any>;
    findUnique(args: { where: Record<string, unknown> }): Promise<any>;
    findMany(args: { where?: Record<string, unknown>; orderBy?: Record<string, string | undefined>; skip?: number; take?: number; select?: Record<string, boolean> }): Promise<any[]>;
    count(args: { where?: Record<string, unknown> }): Promise<number>;
    update(args: { where: Record<string, unknown>; data: Record<string, unknown> }): Promise<any>;
    updateMany(args: { where: Record<string, unknown>; data: Record<string, unknown> }): Promise<{ count: number }>;
  };
  shareLink: {
    create(args: { data: Record<string, unknown> }): Promise<any>;
    findUnique(args: { where: Record<string, unknown> }): Promise<any>;
    findMany(args: { where?: Record<string, unknown>; orderBy?: Record<string, string | undefined>; skip?: number; take?: number; select?: Record<string, boolean> }): Promise<any[]>;
    count(args: { where?: Record<string, unknown> }): Promise<number>;
    update(args: { where: Record<string, unknown>; data: Record<string, unknown> }): Promise<any>;
    updateMany(args: { where: Record<string, unknown>; data: Record<string, unknown> }): Promise<{ count: number }>;
    aggregate(args: { where?: Record<string, unknown>; _sum?: Record<string, boolean> }): Promise<any>;
  };
  activity: {
    create(args: { data: Record<string, unknown> }): Promise<any>;
    findMany(args: { where?: Record<string, unknown>; orderBy?: Record<string, string | undefined>; skip?: number; take?: number; select?: Record<string, boolean> }): Promise<any[]>;
    count(args: { where?: Record<string, unknown> }): Promise<number>;
  };
}

function num(v: bigint | number | null | undefined): number {
  if (v == null) return 0;
  return typeof v === "bigint" ? Number(v) : v;
}
function ms(v: Date | null | undefined): number | null {
  return v ? v.getTime() : null;
}
function metaToObj(m: unknown): Record<string, unknown> | null {
  if (m == null) return null;
  return typeof m === "object" ? (m as Record<string, unknown>) : null;
}

export class PrismaRepo implements Repo {
  private db: PrismaClientLike;

  constructor() {
    // Lazy require keeps the generated client out of mock/test mode. The real
    // PrismaClient satisfies PrismaClientLike at runtime in Supabase mode.
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const { PrismaClient } = require("@prisma/client") as { PrismaClient: new () => PrismaClientLike };
    this.db = new PrismaClient();
  }

  private toUser(u: {
    id: string;
    email: string;
    passwordHash: string;
    displayName: string | null;
    createdAt: Date;
    storageUsedBytes: bigint;
    wrongPasswordCount: number;
    lockedUntil: Date | null;
  }): User {
    return {
      id: u.id,
      email: u.email,
      passwordHash: u.passwordHash,
      displayName: u.displayName,
      createdAt: u.createdAt.getTime(),
      storageUsedBytes: num(u.storageUsedBytes),
      wrongPasswordCount: u.wrongPasswordCount,
      lockedUntil: ms(u.lockedUntil),
    };
  }

  private toFile(f: {
    id: string;
    ownerId: string;
    fileName: string;
    sizeBytes: bigint;
    mimeType: string;
    storageKey: string;
    createdAt: Date;
    deletedAt: Date | null;
  }): FileRecord {
    return {
      id: f.id,
      ownerId: f.ownerId,
      fileName: f.fileName,
      sizeBytes: num(f.sizeBytes),
      mimeType: f.mimeType,
      storageKey: f.storageKey,
      createdAt: f.createdAt.getTime(),
      deletedAt: ms(f.deletedAt),
    };
  }

  private toLink(l: {
    id: string;
    ownerId: string;
    fileId: string;
    tokenHash: string;
    passwordHash: string | null;
    expiresAt: Date;
    maxDownloads: number | null;
    downloadCount: number;
    oneTime: boolean;
    revoked: boolean;
    createdAt: Date;
    fileName: string;
    fileSize: bigint;
    fileType: string;
    storageKey: string;
  }): ShareLink {
    return {
      id: l.id,
      ownerId: l.ownerId,
      fileId: l.fileId,
      tokenHash: l.tokenHash,
      passwordHash: l.passwordHash,
      expiresAt: l.expiresAt.getTime(),
      maxDownloads: l.maxDownloads,
      downloadCount: l.downloadCount,
      oneTime: l.oneTime,
      revoked: l.revoked,
      createdAt: l.createdAt.getTime(),
      fileName: l.fileName,
      fileSize: num(l.fileSize),
      fileType: l.fileType,
      storageKey: l.storageKey,
    };
  }

  async createUser(input: { email: string; passwordHash: string; displayName: string | null }) {
    const u = await this.db.user.create({
      data: { email: input.email.toLowerCase(), passwordHash: input.passwordHash, displayName: input.displayName },
    });
    return this.toUser(u);
  }

  async getUserById(id: ID) {
    const u = await this.db.user.findUnique({ where: { id } });
    return u ? this.toUser(u) : null;
  }

  async getUserByEmail(email: string) {
    const u = await this.db.user.findUnique({ where: { email: email.toLowerCase() } });
    return u ? this.toUser(u) : null;
  }

  async updateUser(id: ID, patch: Partial<User>) {
    const u = await this.db.user.update({
      where: { id },
      data: {
        ...(patch.displayName !== undefined ? { displayName: patch.displayName } : {}),
        ...(patch.passwordHash !== undefined ? { passwordHash: patch.passwordHash } : {}),
        ...(patch.storageUsedBytes !== undefined ? { storageUsedBytes: BigInt(patch.storageUsedBytes) } : {}),
        ...(patch.wrongPasswordCount !== undefined ? { wrongPasswordCount: patch.wrongPasswordCount } : {}),
        ...(patch.lockedUntil !== undefined ? { lockedUntil: patch.lockedUntil ? new Date(patch.lockedUntil) : null } : {}),
      },
    });
    return this.toUser(u);
  }

  async recordWrongPassword(id: ID) {
    const u = await this.db.user.update({
      where: { id },
      data: { wrongPasswordCount: { increment: 1 } },
    });
    return { user: this.toUser(u), locked: u.lockedUntil != null };
  }

  async resetWrongPassword(id: ID) {
    await this.db.user.update({ where: { id }, data: { wrongPasswordCount: 0, lockedUntil: null } });
  }

  async createFile(input: {
    ownerId: ID;
    fileName: string;
    sizeBytes: number;
    mimeType: string;
    storageKey: string;
  }) {
    const f = await this.db.file.create({
      data: {
        ownerId: input.ownerId,
        fileName: input.fileName,
        sizeBytes: BigInt(input.sizeBytes),
        mimeType: input.mimeType,
        storageKey: input.storageKey,
      },
    });
    return this.toFile(f);
  }

  async getFile(id: ID) {
    const f = await this.db.file.findUnique({ where: { id } });
    return f ? this.toFile(f) : null;
  }

  async getFileByStorageKey(storageKey: string) {
    const f = await this.db.file.findUnique({ where: { storageKey } });
    return f ? this.toFile(f) : null;
  }

  private fileWhere(ownerId: ID, opts: ListOpts) {
    const where: Record<string, unknown> = { ownerId, deletedAt: null };
    if (opts.search) where.fileName = { contains: opts.search, mode: "insensitive" };
    if (opts.type) where.mimeType = { startsWith: opts.type.toLowerCase() };
    return where;
  }

  async listFiles(ownerId: ID, opts: ListOpts) {
    const where = this.fileWhere(ownerId, opts);
    const [rows, total] = await Promise.all([
      this.db.file.findMany({
        where,
        orderBy: this.fileOrderBy(opts.sort),
        skip: ((opts.page ?? 1) - 1) * (opts.pageSize ?? 20),
        take: opts.pageSize ?? 20,
      }),
      this.db.file.count({ where }),
    ]);
    return { items: rows.map((r) => this.toFile(r)), total };
  }

  private fileOrderBy(sort?: ListOpts["sort"]) {
    switch (sort) {
      case "oldest": return { createdAt: "asc" as const };
      case "name": return { fileName: "asc" as const };
      case "size": return { sizeBytes: "desc" as const };
      default: return { createdAt: "desc" as const };
    }
  }

  async softDeleteFile(id: ID) {
    await this.db.file.update({ where: { id }, data: { deletedAt: new Date() } });
  }

  async addStorageBytes(ownerId: ID, delta: number) {
    await this.db.user.update({
      where: { id: ownerId },
      data: { storageUsedBytes: { increment: BigInt(delta) } },
    });
  }

  async getStorageUsed(ownerId: ID) {
    const u = await this.db.user.findUnique({ where: { id: ownerId } });
    return u ? num(u.storageUsedBytes) : 0;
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
    const l = await this.db.shareLink.create({
      data: {
        ownerId: input.ownerId,
        fileId: input.fileId,
        tokenHash: input.tokenHash,
        passwordHash: input.passwordHash,
        expiresAt: new Date(input.expiresAt),
        maxDownloads: input.maxDownloads,
        oneTime: input.oneTime,
        fileName: input.fileName,
        fileSize: BigInt(input.fileSize),
        fileType: input.fileType,
        storageKey: input.storageKey,
      },
    });
    return this.toLink(l);
  }

  async getLinkByTokenHash(tokenHash: string) {
    const l = await this.db.shareLink.findUnique({ where: { tokenHash } });
    return l ? this.toLink(l) : null;
  }

  async listLinks(ownerId: ID, opts: ListOpts) {
    const where: Record<string, unknown> = { ownerId };
    if (opts.search) where.fileName = { contains: opts.search, mode: "insensitive" };
    if (opts.type) where.fileType = { startsWith: opts.type.toLowerCase() };
    const [rows, total] = await Promise.all([
      this.db.shareLink.findMany({
        where,
        orderBy: this.fileOrderBy(opts.sort),
        skip: ((opts.page ?? 1) - 1) * (opts.pageSize ?? 20),
        take: opts.pageSize ?? 20,
      }),
      this.db.shareLink.count({ where }),
    ]);
    return { items: rows.map((r) => this.toLink(r)), total };
  }

  async incrementDownload(linkId: ID) {
    const link = await this.db.shareLink.findUnique({ where: { id: linkId } });
    if (!link) return null;
    const updated = await this.db.shareLink.updateMany({
      where: {
        id: linkId,
        revoked: false,
        AND: [
          {
            OR: [{ maxDownloads: null }, { downloadCount: { lt: link.maxDownloads ?? 1 } }],
          },
          {
            OR: [{ oneTime: false }, { AND: [{ oneTime: true }, { downloadCount: { lt: 1 } }] }],
          },
        ],
      },
      data: {
        downloadCount: { increment: 1 },
        ...(link.oneTime ? { revoked: true } : {}),
      },
    });
    if (updated.count === 0) return null;
    const refreshed = await this.db.shareLink.findUnique({ where: { id: linkId } });
    return refreshed ? this.toLink(refreshed) : null;
  }

  async revokeLink(linkId: ID) {
    await this.db.shareLink.update({ where: { id: linkId }, data: { revoked: true } });
  }

  async extendLink(linkId: ID, expiresAt: number) {
    const l = await this.db.shareLink.update({
      where: { id: linkId },
      data: { expiresAt: new Date(expiresAt), revoked: false },
    });
    return this.toLink(l);
  }

  async countLinksForFile(fileId: ID) {
    return this.db.shareLink.count({ where: { fileId } });
  }

  async lastDownloadAtForFile(fileId: ID) {
    const rows = await this.db.activity.findMany({
      where: { type: "download", meta: { path: ["fileId"], equals: fileId } },
      orderBy: { at: "desc" },
      take: 1,
    });
    return rows[0] ? rows[0].at.getTime() : null;
  }

  async addActivity(input: {
    ownerId: ID;
    type: ActivityType;
    detail: string;
    meta?: Record<string, unknown> | null;
  }) {
    await this.db.activity.create({
      data: {
        ownerId: input.ownerId,
        type: input.type,
        detail: input.detail,
        meta: (input.meta ?? null) as object | null,
      },
    });
  }

  async listActivity(ownerId: ID, opts: ListOpts) {
    const where: Record<string, unknown> = { ownerId };
    if (opts.search) where.OR = [{ detail: { contains: opts.search, mode: "insensitive" } }, { type: { contains: opts.search } }];
    const [rows, total] = await Promise.all([
      this.db.activity.findMany({
        where,
        orderBy: { at: "desc" },
        skip: ((opts.page ?? 1) - 1) * (opts.pageSize ?? 20),
        take: opts.pageSize ?? 20,
      }),
      this.db.activity.count({ where }),
    ]);
    const items: ActivityLog[] = rows.map((r) => ({
      id: r.id,
      ownerId: r.ownerId,
      type: r.type as ActivityType,
      detail: r.detail,
      at: r.at.getTime(),
      meta: metaToObj(r.meta),
    }));
    return { items, total };
  }

  async deleteExpired() {
    const now = new Date();
    const expired = await this.db.shareLink.findMany({ where: { revoked: false, expiresAt: { lte: now } } });
    const linkIds = expired.map((l) => l.id);
    if (linkIds.length) {
      await this.db.shareLink.updateMany({ where: { id: { in: linkIds } }, data: { revoked: true } });
    }
    // Files with no active (non-revoked) links become reclaimable.
    const activeFileIds = (
      await this.db.shareLink.findMany({ where: { revoked: false }, select: { fileId: true } })
    ).map((l) => l.fileId);
    const orphans = await this.db.file.findMany({
      where: { deletedAt: null, id: { notIn: activeFileIds } },
      select: { id: true, storageKey: true },
    });
    const fileIds = orphans.map((f) => f.id);
    const storageKeys = orphans.map((f) => f.storageKey);
    if (fileIds.length) {
      await this.db.file.updateMany({ where: { id: { in: fileIds } }, data: { deletedAt: now } });
    }
    return { fileIds, linksRemoved: linkIds.length, storageKeys };
  }

  async stats(ownerId: ID): Promise<Stats> {
    const [user, fileCount, activeLinks, totalDownloads, uploads, downloads, byType] = await Promise.all([
      this.db.user.findUnique({ where: { id: ownerId } }),
      this.db.file.count({ where: { ownerId, deletedAt: null } }),
      this.db.shareLink.count({ where: { ownerId, revoked: false } }),
      this.db.shareLink.aggregate({ where: { ownerId }, _sum: { downloadCount: true } }),
      this.db.activity.findMany({ where: { ownerId, type: "upload" }, select: { at: true } }),
      this.db.activity.findMany({ where: { ownerId, type: "download" }, select: { at: true } }),
      this.db.file.findMany({ where: { ownerId, deletedAt: null }, select: { mimeType: true, sizeBytes: true } }),
    ]);

    const days = 14;
    const dayMs = 86400000;
    const now = Date.now();
    const buckets: DailyPoint[] = [];
    const dlBuckets: DailyPoint[] = [];
    const idx = new Map<string, number>();
    for (let i = days - 1; i >= 0; i--) {
      const key = new Date(now - i * dayMs).toISOString().slice(0, 10);
      idx.set(key, buckets.length);
      buckets.push({ date: key, count: 0 });
      dlBuckets.push({ date: key, count: 0 });
    }
    for (const u of uploads) {
      const k = u.at.toISOString().slice(0, 10);
      const i = idx.get(k);
      if (i != null) buckets[i].count += 1;
    }
    for (const d of downloads) {
      const k = d.at.toISOString().slice(0, 10);
      const i = idx.get(k);
      if (i != null) dlBuckets[i].count += 1;
    }
    const typeMap = new Map<string, { type: string; count: number; bytes: number }>();
    for (const f of byType) {
      const p = (f.mimeType || "").split("/")[0] || "other";
      const cur = typeMap.get(p) ?? { type: p, count: 0, bytes: 0 };
      cur.count += 1;
      cur.bytes += num(f.sizeBytes);
      typeMap.set(p, cur);
    }

    return {
      storageUsedBytes: num(user?.storageUsedBytes),
      storageLimitBytes: STORAGE_LIMIT_BYTES,
      fileCount,
      activeLinks,
      totalDownloads: totalDownloads._sum.downloadCount ?? 0,
      uploadsByDay: buckets,
      downloadsByDay: dlBuckets,
      byType: [...typeMap.values()].sort((a, b) => b.bytes - a.bytes),
    };
  }
}
