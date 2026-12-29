import express, { type Request, type Response, type NextFunction } from "express";
import QRCode from "qrcode";
import { z } from "zod";
import { config, isAllowedType, isProduction } from "./config";
import { getRepo } from "./db";
import { getMemoryStorage, getStorage, MEMORY_PREFIX, type StorageProvider } from "./storage";
import {
  clearSessionCookie,
  optionalAuth,
  requireAuth,
  setSessionCookie,
} from "./auth";
import {
  asyncHandler,
  badRequest,
  conflict,
  errorHandler,
  forbidden,
  HttpError,
  notFound,
  notFoundHandler,
  tooMany,
  unauthorized,
} from "./errors";
import {
  generateToken,
  hashLinkPassword,
  hashPassword,
  sha256,
  verifyLinkPassword,
  verifyPassword,
  signCookieValue,
  unsignCookieValue,
} from "./crypto";
import { rateLimit, clientKey } from "./rateLimit";
import { randomId } from "./crypto";

const MAX_CUSTOM_EXPIRY_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
const DOWNLOAD_GRANT_TTL_MS = 2 * 60 * 1000; // 2 minutes, single use
const GRANT_SECRET = config.SESSION_SECRET;

interface PendingUpload {
  ownerId: string;
  fileName: string;
  fileType: string;
  sizeBytes: number;
  token: string;
  tokenHash: string;
  passwordHash: string | null;
  expiresAt: number;
  maxDownloads: number | null;
  oneTime: boolean;
  fileKey: string;
  createdAt: number;
}

const pending = new Map<string, PendingUpload>();
const usedGrants = new Set<string>();
// Per-token failed password lockout (prevents brute force on link passwords).
const linkFails = new Map<string, { count: number; lockedUntil: number }>();

function linkUrl(token: string): string {
  return `${config.VAULTDROP_BASE_URL.replace(/\/$/, "")}/d/${token}`;
}

function publicUser(u: { id: string; email: string; displayName: string | null; createdAt: number; storageUsedBytes: number }) {
  return {
    id: u.id,
    email: u.email,
    displayName: u.displayName,
    createdAt: u.createdAt,
    storageUsedBytes: u.storageUsedBytes,
  };
}

function expiryFromChoice(choice: string, customExpiresAt?: number): number {
  const now = Date.now();
  switch (choice) {
    case "1h": return now + 60 * 60 * 1000;
    case "1d": return now + 24 * 60 * 60 * 1000;
    case "7d": return now + 7 * 24 * 60 * 60 * 1000;
    case "custom":
      if (!customExpiresAt) throw badRequest("customExpiresAt is required for custom expiry", "invalid_expiry");
      if (!Number.isFinite(customExpiresAt)) throw badRequest("Invalid expiry", "invalid_expiry");
      if (customExpiresAt <= now) throw badRequest("Expiry must be in the future", "invalid_expiry");
      if (customExpiresAt - now > MAX_CUSTOM_EXPIRY_MS)
        throw badRequest("Expiry cannot exceed 30 days", "invalid_expiry");
      return customExpiresAt;
    default:
      throw badRequest("Unknown expiry choice", "invalid_expiry");
  }
}

// ---- Validation schemas ----
const signupSchema = z.object({
  email: z.string().email().max(254),
  password: z.string().min(8).max(200),
  displayName: z.string().max(80).optional().nullable(),
});
const loginSchema = z.object({ email: z.string().email(), password: z.string().min(1).max(200) });
type PrepareOptions = z.infer<ReturnType<typeof makePrepareOptions>>;
function makePrepareOptions() {
  return z.object({
      expiry: z.enum(["1h", "1d", "7d", "custom"]),
      customExpiresAt: z.number().optional(),
      oneTime: z.boolean().optional(),
      password: z.string().min(1).max(200).optional(),
      maxDownloads: z.number().int().min(1).max(1000).optional().nullable(),
      downloadLimit: z.number().int().min(1).max(1000).optional(),
    });
}

const prepareSchema = z.object({
  fileName: z.string().min(1).max(255),
  fileType: z.string().min(1).max(120),
  sizeBytes: z.number().int().positive().max(config.VAULTDROP_MAX_FILE_BYTES),
  options: makePrepareOptions().optional(),
});
const completeSchema = z.object({ ticket: z.string().min(1) });
const extendSchema = z.object({ expiresAt: z.number().int().positive() });
const verifySchema = z.object({ password: z.string().max(200).optional() });
const grantSchema = z.object({ password: z.string().max(200).optional() });

function linkView(link: {
  id: string; token: string; fileName: string; fileSize: number; fileType: string;
  expiresAt: number; maxDownloads: number | null; downloadCount: number; oneTime: boolean;
  passwordHash: string | null; revoked: boolean; createdAt: number; storageKey: string;
}, qr: string) {
  return {
    id: link.id,
    token: link.token,
    url: linkUrl(link.token),
    qrCodeData: qr,
    fileName: link.fileName,
    fileSize: link.fileSize,
    fileType: link.fileType,
    expiresAt: link.expiresAt,
    maxDownloads: link.maxDownloads,
    downloadCount: link.downloadCount,
    oneTime: link.oneTime,
    hasPassword: Boolean(link.passwordHash),
    revoked: link.revoked,
    createdAt: link.createdAt,
    storageKey: link.storageKey,
  };
}

function makeGrant(tokenHash: string): string {
  const payload = { h: tokenHash, exp: Date.now() + DOWNLOAD_GRANT_TTL_MS, n: randomId() };
  return signCookieValue(JSON.stringify(payload), GRANT_SECRET);
}

function verifyGrant(grant: string, tokenHash: string): boolean {
  const raw = unsignCookieValue(grant, GRANT_SECRET);
  if (!raw) return false;
  try {
    const payload = JSON.parse(raw) as { h: string; exp: number; n: string };
    if (payload.h !== tokenHash) return false;
    if (payload.exp < Date.now()) return false;
    if (usedGrants.has(payload.n)) return false;
    usedGrants.add(payload.n);
    return true;
  } catch {
    return false;
  }
}

// Deliver the file bytes (memory) or redirect to a short-lived signed URL.
async function deliverFile(res: Response, storage: StorageProvider, fileKey: string) {
  const downloadUrl = await storage.getDownloadUrl(fileKey, 60);
  if (storage.isMemoryUrl && storage.isMemoryUrl(downloadUrl)) {
    const mem = getMemoryStorage();
    const key = downloadUrl.startsWith(MEMORY_PREFIX) ? downloadUrl.slice(MEMORY_PREFIX.length) : downloadUrl;
    const obj = mem ? await mem.getObject(key) : null;
    if (!obj) throw notFound("File content unavailable.", "file_unavailable");
    res.setHeader("Content-Type", obj.contentType || "application/octet-stream");
    res.setHeader("Content-Length", String(obj.size));
    res.setHeader("Content-Disposition", `attachment; filename="download"`);
    res.setHeader("Cache-Control", "no-store");
    res.status(200).end(obj.buffer);
    return;
  }
  res.redirect(302, downloadUrl);
}

export interface CreateAppOptions {
  serveStatic?: boolean;
  staticDir?: string;
}

export function createApp(opts: CreateAppOptions = {}) {
  const app = express();
  app.set("trust proxy", true);
  app.use(express.json({ limit: "1mb" }));
  app.use(express.urlencoded({ extended: false }));

  app.get("/api/health", (_req, res) => {
    res.json({ ok: true, mode: config.mode, time: Date.now() });
  });

  // ---------------- AUTH ----------------
  app.post(
    "/api/auth/signup",
    asyncHandler(async (req, res) => {
      const rl = rateLimit("signup", clientKey(req, "anon"), config.VAULTDROP_SIGNUP_RATE_MAX, 60_000);
      if (!rl.allowed) return res.status(429).json({ error: { code: "rate_limited", message: "Too many signups. Try again shortly.", details: { retryAfterSec: rl.retryAfterSec } } });
      const body = signupSchema.parse(req.body);
      const repo = getRepo();
      const existing = await repo.getUserByEmail(body.email);
      if (existing) throw conflict("An account with this email already exists.", "email_taken");
      const passwordHash = await hashPassword(body.password);
      const user = await repo.createUser({
        email: body.email,
        passwordHash,
        displayName: body.displayName ?? null,
      });
      await repo.addActivity({ ownerId: user.id, type: "signup", detail: `Account created for ${user.email}` });
      setSessionCookie(res, user.id);
      res.status(201).json({ user: publicUser(user) });
    }),
  );

  app.post(
    "/api/auth/login",
    asyncHandler(async (req, res) => {
      const rl = rateLimit("login", clientKey(req, "anon"), config.VAULTDROP_LOGIN_RATE_MAX, 60_000);
      if (!rl.allowed) return res.status(429).json({ error: { code: "rate_limited", message: "Too many attempts. Try again shortly.", details: { retryAfterSec: rl.retryAfterSec } } });
      const body = loginSchema.parse(req.body);
      const repo = getRepo();
      const user = await repo.getUserByEmail(body.email);
      if (!user) throw unauthorized("Invalid email or password.", "invalid_credentials");
      if (user.lockedUntil && user.lockedUntil > Date.now()) {
        const mins = Math.ceil((user.lockedUntil - Date.now()) / 60000);
        throw new HttpError(423, "account_locked", `Account locked. Try again in ${mins} minute(s).`);
      }
      const ok = await verifyPassword(body.password, user.passwordHash);
      if (!ok) {
        const { user: updated, locked } = await repo.recordWrongPassword(user.id);
        const attemptsLeft = Math.max(0, config.VAULTDROP_MAX_WRONG_PASSWORD - updated.wrongPasswordCount);
        if (updated.wrongPasswordCount >= config.VAULTDROP_MAX_WRONG_PASSWORD) {
          const until = Date.now() + config.VAULTDROP_LOCK_MINUTES * 60000;
          await repo.updateUser(user.id, { lockedUntil: until });
          await repo.addActivity({ ownerId: user.id, type: "locked", detail: "Account locked after repeated wrong passwords" });
          throw new HttpError(423, "account_locked", `Too many wrong passwords. Account locked for ${config.VAULTDROP_LOCK_MINUTES} minutes.`);
        }
        if (locked) throw new HttpError(423, "account_locked", "Account locked.");
        throw unauthorized(`Invalid email or password. ${attemptsLeft} attempt(s) left.`, "invalid_credentials");
      }
      await repo.resetWrongPassword(user.id);
      await repo.addActivity({ ownerId: user.id, type: "login", detail: "Signed in" });
      setSessionCookie(res, user.id);
      res.json({ user: publicUser(user) });
    }),
  );

  app.post(
    "/api/auth/logout",
    asyncHandler(async (req, res) => {
      if (req.user) await getRepo().addActivity({ ownerId: req.user.id, type: "logout", detail: "Signed out" });
      clearSessionCookie(res);
      res.json({ ok: true });
    }),
  );

  app.get("/api/auth/me", optionalAuth, (req, res) => {
    res.json({ user: req.user ? publicUser(req.user) : null });
  });

  // ---------------- FILES / UPLOAD ----------------
  app.post(
    "/api/files/prepare",
    requireAuth,
    asyncHandler(async (req, res) => {
      const body = prepareSchema.parse(req.body);
      const repo = getRepo();
      if (body.sizeBytes > config.VAULTDROP_MAX_FILE_BYTES)
        throw badRequest(`File exceeds the ${config.VAULTDROP_MAX_FILE_BYTES / (1024 * 1024)} MB limit.`, "file_too_large");
      // type validation (server-side, never trust client)
      if (!isAllowedType(body.fileType))
        throw badRequest("File type not allowed.", "type_not_allowed");

      const opts: PrepareOptions = body.options ?? ({} as PrepareOptions);
      const expiresAt = expiryFromChoice(opts.expiry ?? "1d", opts.customExpiresAt);
      const token = generateToken(32);
      const tokenHash = sha256(token);
      const passwordHash = opts.password ? hashLinkPassword(opts.password) : null;
      const maxDownloads =
        opts.maxDownloads ?? (opts.downloadLimit != null ? opts.downloadLimit : null);

      const storage = getStorage();
      const upload = await storage.createUpload(body.fileName, body.fileType);

      const ticketId = randomId("t_");
      pending.set(ticketId, {
        ownerId: req.user!.id,
        fileName: body.fileName,
        fileType: body.fileType,
        sizeBytes: body.sizeBytes,
        token,
        tokenHash,
        passwordHash,
        expiresAt,
        maxDownloads,
        oneTime: Boolean(opts.oneTime),
        fileKey: upload.fileKey,
        createdAt: Date.now(),
      });

      res.status(201).json({
        ticketId,
        fileKey: upload.fileKey,
        token,
        url: linkUrl(token),
        upload: { mode: upload.mode, uploadUrl: upload.uploadUrl, method: upload.method ?? "PUT" },
      });
    }),
  );

  // Direct (mock/dev) upload: client POSTs the raw file bytes.
  app.post(
    "/api/files/direct",
    requireAuth,
    express.raw({ type: () => true, limit: config.VAULTDROP_MAX_FILE_BYTES + 4096 }),
    asyncHandler(async (req: Request, res: Response) => {
      const ticketId = String(req.query.ticket ?? "");
      const p = pending.get(ticketId);
      if (!p || p.ownerId !== req.user!.id) throw badRequest("Invalid or expired upload ticket.", "invalid_ticket");
      const buf = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
      if (buf.length === 0) throw badRequest("Empty upload.", "empty_upload");
      if (buf.length > config.VAULTDROP_MAX_FILE_BYTES)
        throw badRequest("File exceeds size limit.", "file_too_large");
      const storage = getStorage();
      if (storage.mode !== "direct") throw badRequest("Direct upload not supported here.", "mode");
      await storage.saveDirect(p.fileKey, buf, p.fileType);
      res.json({ ok: true, fileKey: p.fileKey });
    }),
  );

  // Finalize: create the file + share link records.
  app.post(
    "/api/files/complete",
    requireAuth,
    asyncHandler(async (req, res) => {
      const body = completeSchema.parse(req.body);
      const p = pending.get(body.ticket);
      if (!p || p.ownerId !== req.user!.id) throw badRequest("Invalid or expired upload ticket.", "invalid_ticket");
      const storage = getStorage();
      const obj = await storage.getObject(p.fileKey);
      if (!obj) throw badRequest("We didn't receive the file bytes yet.", "no_bytes");
      const repo = getRepo();
      const file = await repo.createFile({
        ownerId: p.ownerId,
        fileName: p.fileName,
        sizeBytes: p.sizeBytes,
        mimeType: p.fileType,
        storageKey: p.fileKey,
      });
      await repo.addStorageBytes(p.ownerId, p.sizeBytes);
      const link = await repo.createLink({
        ownerId: p.ownerId,
        fileId: file.id,
        tokenHash: p.tokenHash,
        passwordHash: p.passwordHash,
        expiresAt: p.expiresAt,
        maxDownloads: p.maxDownloads,
        oneTime: p.oneTime,
        fileName: p.fileName,
        fileSize: p.sizeBytes,
        fileType: p.fileType,
        storageKey: p.fileKey,
      });
      pending.delete(body.ticket);
      await repo.addActivity({ ownerId: p.ownerId, type: "upload", detail: `Uploaded ${p.fileName}`, meta: { fileId: file.id } });
      await repo.addActivity({ ownerId: p.ownerId, type: "link_created", detail: `Created link for ${p.fileName}`, meta: { linkId: link.id } });
      const qr = await QRCode.toDataURL(linkUrl(p.token));
      res.status(201).json({ link: linkView({ ...link, token: p.token }, qr) });
    }),
  );

  // ---------------- LISTING ----------------
  function listQuery(req: Request) {
    return {
      search: typeof req.query.search === "string" ? req.query.search : undefined,
      type: typeof req.query.type === "string" ? req.query.type : undefined,
      page: req.query.page ? Number(req.query.page) : 1,
      pageSize: req.query.pageSize ? Number(req.query.pageSize) : 20,
      sort: (typeof req.query.sort === "string" ? req.query.sort : "newest") as "newest" | "oldest" | "name" | "size",
    };
  }

  app.get(
    "/api/files",
    requireAuth,
    asyncHandler(async (req, res) => {
      const repo = getRepo();
      const { items, total } = await repo.listFiles(req.user!.id, listQuery(req));
      const storageUsed = await repo.getStorageUsed(req.user!.id);
      const views = await Promise.all(
        items.map(async (f) => ({
          id: f.id,
          fileName: f.fileName,
          sizeBytes: f.sizeBytes,
          mimeType: f.mimeType,
          createdAt: f.createdAt,
          links: await repo.countLinksForFile(f.id),
          lastDownloadAt: await repo.lastDownloadAtForFile(f.id),
        })),
      );
      res.json({ items: views, total, storageUsedBytes: storageUsed, storageLimitBytes: 2 * 1024 * 1024 * 1024 });
    }),
  );

  app.get(
    "/api/links",
    requireAuth,
    asyncHandler(async (req, res) => {
      const repo = getRepo();
      const { items, total } = await repo.listLinks(req.user!.id, listQuery(req));
      const views = items.map((l) => ({
        id: l.id,
        shareUrl: null, // raw token is not stored server-side; client supplies it from its cache
        fileName: l.fileName,
        fileSize: l.fileSize,
        fileType: l.fileType,
        expiresAt: l.expiresAt,
        maxDownloads: l.maxDownloads,
        downloadCount: l.downloadCount,
        oneTime: l.oneTime,
        hasPassword: Boolean(l.passwordHash),
        revoked: l.revoked,
        createdAt: l.createdAt,
      }));
      res.json({ items: views, total });
    }),
  );

  // We need the raw token to show the link. Store token->tokenHash mapping for
  // owner lookups is impractical (we only keep hashes), so the token is returned
  // at creation time and the client keeps it. For re-display we expose it per-id
  // only if the client supplies it; otherwise they re-create. To keep UX smooth,
  // we return a resolvable URL using a lookup that the client already cached.
  app.get(
    "/api/links/:id",
    requireAuth,
    asyncHandler(async (req, res) => {
      const repo = getRepo();
      const all = await repo.listLinks(req.user!.id, { page: 1, pageSize: 1000 });
      const link = all.items.find((l) => l.id === req.params.id);
      if (!link) throw notFound("Link not found.", "not_found");
      if (link.revoked) throw forbidden("Link is revoked.", "revoked");
      res.json({ link: { ...link, shareUrl: null } });
    }),
  );

  app.get(
    "/api/links/:id/qr",
    requireAuth,
    asyncHandler(async (req, res) => {
      const repo = getRepo();
      const all = await repo.listLinks(req.user!.id, { page: 1, pageSize: 1000 });
      const link = all.items.find((l) => l.id === req.params.id);
      if (!link) throw notFound("Link not found.", "not_found");
      // We don't keep the raw token server-side; the client passes ?token=.
      const token = typeof req.query.token === "string" ? req.query.token : "";
      if (!token) throw badRequest("token query param required to render QR.", "missing_token");
      const buf = await QRCode.toBuffer(linkUrl(token), { width: 320, margin: 2 });
      res.setHeader("Content-Type", "image/png");
      res.setHeader("Cache-Control", "private, max-age=300");
      res.status(200).end(buf);
    }),
  );

  app.post(
    "/api/links/:id/revoke",
    requireAuth,
    asyncHandler(async (req, res) => {
      const repo = getRepo();
      const all = await repo.listLinks(req.user!.id, { page: 1, pageSize: 1000 });
      const link = all.items.find((l) => l.id === req.params.id);
      if (!link) throw notFound("Link not found.", "not_found");
      await repo.revokeLink(link.id);
      await repo.addActivity({ ownerId: req.user!.id, type: "revoked", detail: `Revoked link for ${link.fileName}`, meta: { linkId: link.id } });
      res.json({ ok: true });
    }),
  );

  app.post(
    "/api/links/:id/extend",
    requireAuth,
    asyncHandler(async (req, res) => {
      const body = extendSchema.parse(req.body);
      if (body.expiresAt <= Date.now()) throw badRequest("New expiry must be in the future.", "invalid_expiry");
      if (body.expiresAt - Date.now() > MAX_CUSTOM_EXPIRY_MS) throw badRequest("Expiry cannot exceed 30 days.", "invalid_expiry");
      const repo = getRepo();
      const all = await repo.listLinks(req.user!.id, { page: 1, pageSize: 1000 });
      const link = all.items.find((l) => l.id === req.params.id);
      if (!link) throw notFound("Link not found.", "not_found");
      const updated = await repo.extendLink(link.id, body.expiresAt);
      await repo.addActivity({ ownerId: req.user!.id, type: "extended", detail: `Extended link for ${link.fileName}` });
      res.json({ link: { ...updated, shareUrl: null } });
    }),
  );

  app.post(
    "/api/files/:id/delete",
    requireAuth,
    asyncHandler(async (req, res) => {
      const repo = getRepo();
      const file = await repo.getFile(req.params.id);
      if (!file || file.ownerId !== req.user!.id) throw notFound("File not found.", "not_found");
      // revoke its links and remove the physical object
      const { items: links } = await repo.listLinks(req.user!.id, { page: 1, pageSize: 1000 });
      for (const l of links.filter((l) => l.fileId === file.id)) await repo.revokeLink(l.id);
      await repo.softDeleteFile(file.id);
      await repo.addStorageBytes(req.user!.id, -file.sizeBytes);
      await getStorage().deleteObject(file.storageKey);
      await repo.addActivity({ ownerId: req.user!.id, type: "deleted", detail: `Deleted ${file.fileName}`, meta: { fileId: file.id } });
      res.json({ ok: true });
    }),
  );

  app.get(
    "/api/activity",
    requireAuth,
    asyncHandler(async (req, res) => {
      const repo = getRepo();
      const { items, total } = await repo.listActivity(req.user!.id, listQuery(req));
      res.json({ items, total });
    }),
  );

  app.get(
    "/api/stats",
    requireAuth,
    asyncHandler(async (req, res) => {
      const stats = await getRepo().stats(req.user!.id);
      res.json(stats);
    }),
  );

  // ---------------- PUBLIC DOWNLOAD ----------------
  async function resolveLink(token: string) {
    const tokenHash = sha256(token);
    return getRepo().getLinkByTokenHash(tokenHash);
  }

  function publicStatus(link: NonNullable<Awaited<ReturnType<typeof resolveLink>>>) {
    if (link.revoked) return "revoked" as const;
    if (link.expiresAt <= Date.now()) return "expired" as const;
    if (link.oneTime && link.downloadCount >= 1) return "limit" as const;
    if (link.maxDownloads != null && link.downloadCount >= link.maxDownloads) return "limit" as const;
    return "ok" as const;
  }

  app.get(
    "/api/d/:token/info",
    asyncHandler(async (req, res) => {
      const link = await resolveLink(req.params.token);
      if (!link) return res.json({ status: "notfound", needsPassword: false, fileName: null, fileType: null, fileSize: null, expiresAt: null, downloadsLeft: null });
      const status = publicStatus(link);
      const downloadsLeft =
        link.maxDownloads != null ? Math.max(0, link.maxDownloads - link.downloadCount) : link.oneTime ? Math.max(0, 1 - link.downloadCount) : null;
      res.json({
        status,
        needsPassword: Boolean(link.passwordHash) && status === "ok",
        fileName: link.fileName,
        fileType: link.fileType,
        fileSize: link.fileSize,
        expiresAt: link.expiresAt,
        downloadsLeft,
      });
    }),
  );

  app.post(
    "/api/d/:token/grant",
    asyncHandler(async (req, res) => {
      const body = grantSchema.parse(req.body);
      const link = await resolveLink(req.params.token);
      if (!link) throw notFound("This link does not exist.", "not_found");
      if (link.revoked) throw forbidden("This link was revoked.", "revoked");
      if (link.expiresAt <= Date.now()) throw forbidden("This link has expired.", "expired");

      // Per-token brute-force protection on the link password.
      const fail = linkFails.get(link.tokenHash);
      if (fail && fail.lockedUntil > Date.now()) {
        const mins = Math.ceil((fail.lockedUntil - Date.now()) / 60000);
        throw new HttpError(429, "locked", `Too many wrong passwords. Try again in ${mins} minute(s).`);
      }
      if (link.passwordHash) {
        const ok = body.password != null && verifyLinkPassword(body.password, link.passwordHash);
        if (!ok) {
          const f = linkFails.get(link.tokenHash) ?? { count: 0, lockedUntil: 0 };
          f.count += 1;
          if (f.count >= config.VAULTDROP_MAX_WRONG_PASSWORD) {
            f.lockedUntil = Date.now() + config.VAULTDROP_LOCK_MINUTES * 60000;
          }
          linkFails.set(link.tokenHash, f);
          const left = Math.max(0, config.VAULTDROP_MAX_WRONG_PASSWORD - f.count);
          await getRepo().addActivity({ ownerId: link.ownerId, type: "failed_password", detail: `Wrong password on ${link.fileName}` });
          if (f.lockedUntil > Date.now()) throw new HttpError(429, "locked", `Too many wrong passwords. Locked for ${config.VAULTDROP_LOCK_MINUTES} minutes.`);
          throw unauthorized(`Wrong password. ${left} attempt(s) left.`, "wrong_password");
        }
        linkFails.delete(link.tokenHash);
      }
      const grant = makeGrant(link.tokenHash);
      res.json({ grant });
    }),
  );

  app.get(
    "/api/d/:token/file",
    asyncHandler(async (req, res) => {
      const link = await resolveLink(req.params.token);
      if (!link) throw notFound("This link does not exist.", "not_found");
      if (link.revoked) throw forbidden("This link was revoked.", "revoked");
      if (link.expiresAt <= Date.now()) throw forbidden("This link has expired.", "expired");
      const grant = typeof req.query.grant === "string" ? req.query.grant : "";
      if (!grant || !verifyGrant(grant, link.tokenHash)) throw unauthorized("Invalid or expired download grant.", "bad_grant");

      // Atomic limit check + increment.
      const updated = await getRepo().incrementDownload(link.id);
      if (!updated) throw forbidden("Download limit reached or link consumed.", "limit");

      await getRepo().addActivity({ ownerId: link.ownerId, type: "download", detail: `Downloaded ${link.fileName}`, meta: { fileId: link.fileId, linkId: link.id } });
      await deliverFile(res, getStorage(), link.storageKey);
    }),
  );

  // ---------------- CRON: cleanup expired ----------------
  app.all(
    "/api/cron/cleanup",
    asyncHandler(async (req, res) => {
      const auth = req.headers["authorization"];
      // CRON_SECRET is required. The x-vercel-cron header alone is NOT
      // sufficient for authorization — it is spoofable by anyone who can reach
      // the endpoint. A valid bearer secret is always required.
      const secretOk = Boolean(config.CRON_SECRET) && auth === `Bearer ${config.CRON_SECRET}`;
      if (!secretOk) {
        throw new HttpError(401, "unauthorized", "Missing or invalid CRON_SECRET.");
      }
      const result = await getRepo().deleteExpired();
      const storage = getStorage();
      for (const key of result.storageKeys) {
        try {
          await storage.deleteObject(key);
        } catch (e) {
          console.error("[vaultdrop:cron] failed to delete storage key", key, e);
        }
      }
      res.json({ ok: true, linksRemoved: result.linksRemoved, files: result.fileIds.length });
    }),
  );

  // ---------------- STATIC / SPA ----------------
  if (opts.serveStatic && opts.staticDir) {
    const fs = require("node:fs");
    const path = require("node:path");
    const dir = path.resolve(opts.staticDir);
    if (fs.existsSync(dir)) {
      app.use(express.static(dir, { index: false }));
      app.get("*", (req, res, next) => {
        if (req.path.startsWith("/api/")) return next();
        const indexFile = path.join(dir, "index.html");
        if (fs.existsSync(indexFile)) res.sendFile(indexFile);
        else next();
      });
    }
  }

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
