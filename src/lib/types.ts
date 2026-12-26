export interface PublicUser {
  id: string;
  email: string;
  displayName: string | null;
  createdAt: number;
  storageUsedBytes: number;
}

export interface LinkView {
  id: string;
  token: string;
  url: string;
  qrCodeData: string;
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
}

export interface LinkListItem {
  id: string;
  shareUrl: string | null;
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
}

export interface FileView {
  id: string;
  fileName: string;
  sizeBytes: number;
  mimeType: string;
  createdAt: number;
  links: number;
  lastDownloadAt: number | null;
}

export interface ActivityItem {
  id: string;
  ownerId: string;
  type:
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
  detail: string;
  at: number;
  meta?: Record<string, unknown> | null;
}

export interface DailyPoint {
  date: string;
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

export interface PrepareResult {
  ticketId: string;
  fileKey: string;
  token: string;
  url: string;
  upload: { mode: "signed" | "direct"; uploadUrl?: string; method?: string };
}

export interface PublicLinkInfo {
  status: "ok" | "expired" | "revoked" | "limit" | "notfound";
  needsPassword: boolean;
  fileName: string | null;
  fileType: string | null;
  fileSize: number | null;
  expiresAt: number | null;
  downloadsLeft: number | null;
}

export interface ExpiryChoice {
  value: "1h" | "1d" | "7d" | "custom";
  label: string;
  hours: number;
}

export const EXPIRY_CHOICES: ExpiryChoice[] = [
  { value: "1h", label: "1 hour", hours: 1 },
  { value: "1d", label: "1 day", hours: 24 },
  { value: "7d", label: "7 days", hours: 168 },
  { value: "custom", label: "Custom", hours: 0 },
];
