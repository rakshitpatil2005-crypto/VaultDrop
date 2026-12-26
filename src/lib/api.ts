/**
 * Thin API client. Uses relative URLs (same-origin) so cookies, uploads and
 * downloads work on Vercel without the browser ever reaching Supabase service
 * keys. No secrets are embedded in the client bundle.
 */
export class ApiError extends Error {
  code: string;
  status: number;
  details?: unknown;
  constructor(message: string, status: number, code: string, details?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

const BASE = import.meta.env.VITE_API_BASE ?? "";

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${BASE}${path}`, {
      credentials: "include",
      ...init,
      headers: {
        ...(init.body && !(init.body instanceof FormData)
          ? { "Content-Type": "application/json" }
          : {}),
        ...(init.headers || {}),
      },
    });
  } catch {
    throw new ApiError("Network error. Check your connection and try again.", 0, "network_error");
  }

  const text = await res.text();
  let data: unknown = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      // Never surface raw parse errors to the user.
      if (!res.ok) throw new ApiError("The server returned an unexpected response.", res.status, "bad_response");
      throw new ApiError("Unexpected server response.", res.status, "bad_response");
    }
  }

  if (!res.ok) {
    const err = (data as { error?: { code?: string; message?: string; details?: unknown } } | null)?.error;
    throw new ApiError(
      err?.message ?? `Request failed (${res.status}).`,
      res.status,
      err?.code ?? "request_failed",
      err?.details,
    );
  }
  return data as T;
}

// ---- Auth ----
export const api = {
  signup: (body: { email: string; password: string; displayName?: string | null }) =>
    request<{ user: import("./types").PublicUser }>("/api/auth/signup", { method: "POST", body: JSON.stringify(body) }),
  login: (body: { email: string; password: string }) =>
    request<{ user: import("./types").PublicUser }>("/api/auth/login", { method: "POST", body: JSON.stringify(body) }),
  logout: () => request<{ ok: true }>("/api/auth/logout", { method: "POST" }),
  me: () => request<{ user: import("./types").PublicUser | null }>("/api/auth/me"),

  // ---- Files / upload ----
  prepareUpload: (body: {
    fileName: string;
    fileType: string;
    sizeBytes: number;
    options?: {
      expiry: "1h" | "1d" | "7d" | "custom";
      customExpiresAt?: number;
      oneTime?: boolean;
      password?: string;
      maxDownloads?: number | null;
    };
  }) =>
    request<import("./types").PrepareResult>("/api/files/prepare", { method: "POST", body: JSON.stringify(body) }),

  directUpload: (ticket: string, file: Blob) => {
    const form = new FormData();
    form.append("file", file);
    return fetch(`${BASE}/api/files/direct?ticket=${encodeURIComponent(ticket)}`, {
      method: "POST",
      credentials: "include",
      body: form,
    });
  },

  completeUpload: (ticket: string) =>
    request<{ link: import("./types").LinkView }>("/api/files/complete", { method: "POST", body: JSON.stringify({ ticket }) }),

  listFiles: (params: { search?: string; type?: string; page?: number; pageSize?: number; sort?: string } = {}) =>
    request<{ items: import("./types").FileView[]; total: number; storageUsedBytes: number; storageLimitBytes: number }>(
      `/api/files?${qs(params)}`,
    ),

  deleteFile: (id: string) =>
    request<{ ok: true }>(`/api/files/${id}/delete`, { method: "POST" }),

  // ---- Links ----
  listLinks: (params: { search?: string; type?: string; page?: number; pageSize?: number; sort?: string } = {}) =>
    request<{ items: import("./types").LinkListItem[]; total: number }>(`/api/links?${qs(params)}`),

  revokeLink: (id: string) => request<{ ok: true }>(`/api/links/${id}/revoke`, { method: "POST" }),
  extendLink: (id: string, expiresAt: number) =>
    request<{ link: import("./types").LinkListItem }>(`/api/links/${id}/extend`, { method: "POST", body: JSON.stringify({ expiresAt }) }),
  linkQrUrl: (id: string, token: string) =>
    `${BASE}/api/links/${id}/qr?token=${encodeURIComponent(token)}`,

  // ---- Activity & stats ----
  listActivity: (params: { search?: string; page?: number; pageSize?: number } = {}) =>
    request<{ items: import("./types").ActivityItem[]; total: number }>(`/api/activity?${qs(params)}`),
  stats: () => request<import("./types").Stats>("/api/stats"),

  // ---- Public download flow ----
  linkInfo: (token: string) =>
    request<import("./types").PublicLinkInfo>(`/api/d/${encodeURIComponent(token)}/info`),
  linkGrant: (token: string, password?: string) =>
    request<{ grant: string }>(`/api/d/${encodeURIComponent(token)}/grant`, { method: "POST", body: JSON.stringify({ password }) }),
  fileUrl: (token: string, grant: string) =>
    `${BASE}/api/d/${encodeURIComponent(token)}/file?grant=${encodeURIComponent(grant)}`,
};

function qs(params: Record<string, string | number | undefined>): string {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v != null && v !== "") sp.set(k, String(v));
  }
  return sp.toString();
}
