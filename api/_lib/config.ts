import { z } from "zod";

/**
 * Central configuration + environment validation.
 *
 * The app runs in two modes:
 *  - "mock"    : in-memory repository + in-memory storage. No external services.
 *                This is what dev, CI and the browser tests use.
 *  - "supabase": Prisma + Supabase PostgreSQL and private Supabase Storage.
 *
 * Mode is "auto" by default: it becomes "supabase" only when the Supabase +
 * DATABASE_URL values are present, otherwise it falls back to "mock". This keeps
 * CI green without secrets and lets a real deployment just set the variables.
 *
 * We fail loudly (with a clear, actionable message) when a *required* variable
 * is missing in production/supabase mode. There are no demo/admin passwords.
 */

const MB = 1024 * 1024;

const rawEnv = {
  NODE_ENV: process.env.NODE_ENV,
  VAULTDROP_BASE_URL: process.env.VAULTDROP_BASE_URL,
  SESSION_SECRET: process.env.SESSION_SECRET,
  SUPABASE_URL: process.env.SUPABASE_URL,
  SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
  SUPABASE_ANON_KEY: process.env.SUPABASE_ANON_KEY,
  SUPABASE_STORAGE_BUCKET: process.env.SUPABASE_STORAGE_BUCKET,
  DATABASE_URL: process.env.DATABASE_URL,
  CRON_SECRET: process.env.CRON_SECRET,
  VAULTDROP_ENV: process.env.VAULTDROP_ENV,
  VAULTDROP_MAX_FILE_BYTES: process.env.VAULTDROP_MAX_FILE_BYTES,
  VAULTDROP_ALLOWED_TYPES: process.env.VAULTDROP_ALLOWED_TYPES,
  VAULTDROP_MAX_WRONG_PASSWORD: process.env.VAULTDROP_MAX_WRONG_PASSWORD,
  VAULTDROP_LOCK_MINUTES: process.env.VAULTDROP_LOCK_MINUTES,
  VAULTDROP_SIGNUP_RATE_MAX: process.env.VAULTDROP_SIGNUP_RATE_MAX,
  VAULTDROP_LOGIN_RATE_MAX: process.env.VAULTDROP_LOGIN_RATE_MAX,
};

const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  VAULTDROP_BASE_URL: z.string().url().default("http://localhost:3000"),
  SESSION_SECRET: z.string().min(16).default("dev-insecure-session-secret-change-me"),
  SUPABASE_URL: z.string().url().optional(),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(1).optional(),
  SUPABASE_ANON_KEY: z.string().min(1).optional(),
  SUPABASE_STORAGE_BUCKET: z.string().min(1).default("vaultdrop"),
  // Allow empty strings so the mode check below can report them as "missing"
  DATABASE_URL: z.string().optional(),
  CRON_SECRET: z.string().min(1).optional(),
  VAULTDROP_ENV: z.enum(["auto", "mock", "supabase"]).default("auto"),
  VAULTDROP_MAX_FILE_BYTES: z.coerce.number().int().positive().default(25 * MB),
  VAULTDROP_ALLOWED_TYPES: z.string().default(""),
  VAULTDROP_MAX_WRONG_PASSWORD: z.coerce.number().int().positive().default(5),
  VAULTDROP_LOCK_MINUTES: z.coerce.number().int().positive().default(15),
  VAULTDROP_SIGNUP_RATE_MAX: z.coerce.number().int().positive().default(10),
  VAULTDROP_LOGIN_RATE_MAX: z.coerce.number().int().positive().default(20),
});

export type AppConfig = z.infer<typeof schema>;

let parsed: AppConfig;
try {
  parsed = schema.parse(rawEnv);
} catch (err) {
  if (err instanceof z.ZodError) {
    const issues = err.issues.map((i) => `  - ${i.path.join(".")}: ${i.message}`).join("\n");
    throw new Error(`VaultDrop configuration is invalid:\n${issues}`);
  }
  throw err;
}

const hasSupabase = Boolean(
  parsed.SUPABASE_URL && parsed.SUPABASE_SERVICE_ROLE_KEY && parsed.DATABASE_URL,
);

let mode: "mock" | "supabase";
if (parsed.VAULTDROP_ENV === "mock") {
  mode = "mock";
} else if (parsed.VAULTDROP_ENV === "supabase") {
  mode = "supabase";
} else {
  mode = hasSupabase ? "supabase" : "mock";
}

// Clear, early failure when a real backend is requested but not configured.
if (mode === "supabase") {
  const missing: string[] = [];
  if (!parsed.SUPABASE_URL) missing.push("SUPABASE_URL");
  if (!parsed.SUPABASE_SERVICE_ROLE_KEY) missing.push("SUPABASE_SERVICE_ROLE_KEY");
  if (!parsed.DATABASE_URL) missing.push("DATABASE_URL");
  if (missing.length > 0) {
    throw new Error(
      `VaultDrop was asked to run in "supabase" mode but these variables are missing: ` +
        `${missing.join(", ")}. Set them (see README) or use VAULTDROP_ENV=mock.`,
    );
  }
}

// Production must use a real session secret.
if (parsed.NODE_ENV === "production" && parsed.SESSION_SECRET === "dev-insecure-session-secret-change-me") {
  throw new Error(
    "Running in production but SESSION_SECRET is still the insecure default. " +
      "Generate one with `openssl rand -base64 32` and set it as an environment variable.",
  );
}

export const config: AppConfig & { mode: "mock" | "supabase" } = {
  ...parsed,
  mode,
};

export const isProduction = config.NODE_ENV === "production";
export const isTest = config.NODE_ENV === "test";

// Allowed upload MIME types. Empty string => a sensible default allow-list.
const DEFAULT_ALLOWED = [
  "image/png",
  "image/jpeg",
  "image/gif",
  "image/webp",
  "image/svg+xml",
  "application/pdf",
  "text/plain",
  "text/csv",
  "text/markdown",
  "application/json",
  "application/zip",
  "application/x-zip-compressed",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.ms-powerpoint",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "audio/mpeg",
  "audio/wav",
  "video/mp4",
  "video/webm",
  "application/octet-stream",
];

export const ALLOWED_TYPES: string[] = config.VAULTDROP_ALLOWED_TYPES
  ? config.VAULTDROP_ALLOWED_TYPES.split(",").map((t) => t.trim().toLowerCase()).filter(Boolean)
  : DEFAULT_ALLOWED;

export function isAllowedType(mime: string): boolean {
  const m = (mime || "").toLowerCase();
  if (ALLOWED_TYPES.includes(m)) return true;
  // Also accept any type when octet-stream is allowed (catch-all).
  return ALLOWED_TYPES.includes("application/octet-stream") && m !== "";
}
