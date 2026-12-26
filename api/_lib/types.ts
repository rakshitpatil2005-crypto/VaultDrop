export type ID = string;

export interface User {
  id: ID;
  email: string; // stored lower-cased
  passwordHash: string;
  displayName: string | null;
  createdAt: number;
  storageUsedBytes: number;
  wrongPasswordCount: number;
  lockedUntil: number | null; // epoch ms, null = not locked
}

export type ExpiryChoice = "1h" | "1d" | "7d" | "custom";

export interface ShareLink {
  id: ID;
  ownerId: ID;
  fileId: ID;
  tokenHash: string; // only the hash of the raw token is stored
  passwordHash: string | null; // null = no password
  expiresAt: number; // epoch ms
  maxDownloads: number | null; // null = unlimited
  downloadCount: number;
  oneTime: boolean;
  revoked: boolean;
  createdAt: number;
  // denormalized snapshot for fast listing / public info
  fileName: string;
  fileSize: number;
  fileType: string;
  storageKey: string;
}

export interface FileRecord {
  id: ID;
  ownerId: ID;
  fileName: string;
  sizeBytes: number;
  mimeType: string;
  storageKey: string;
  createdAt: number;
  deletedAt: number | null;
}

export type ActivityType =
  | "signup"
  | "login"
  | "logout"
  | "upload"
  | "link_created"
  | "download"
  | "failed_password"
  | "locked"
  | "revoked"
  | "extended"
  | "deleted";

export interface ActivityLog {
  id: ID;
  ownerId: ID;
  type: ActivityType;
  detail: string;
  at: number;
  meta?: Record<string, unknown> | null;
}

export interface DownloadGrant {
  token: string; // raw link token
  expiresAt: number;
  single: boolean; // one-time grant
}

// ---- Public DTOs (what the API returns to clients) ----

export interface PublicLinkInfo {
  status: "ok" | "expired" | "revoked" | "limit" | "notfound";
  needsPassword: boolean;
  fileName: string | null;
  fileType: string | null;
  fileSize: number | null;
  expiresAt: number | null;
  downloadsLeft: number | null;
}

export interface LinkView {
  id: ID;
  token: string; // raw token, only returned once at creation
  url: string;
  fileName: string;
  fileSize: number;
  fileType: string;
  expiresAt: number;
  maxDownloads: number | null;
  downloadCount: number;
  oneTime: boolean;
  hasPassword: boolean;
  revoked: boolean;
  createdAt: number;
  storageKey: string;
  qrCodeData: string; // data URL of QR
}

export interface FileView {
  id: ID;
  fileName: string;
  sizeBytes: number;
  mimeType: string;
  createdAt: number;
  links: number;
  lastDownloadAt: number | null;
}
