/**
 * Minimal in-memory fixed-window rate limiter. Good enough for a single
 * serverless instance / dev / tests. On Vercel each function instance keeps its
 * own counters; for stricter global limits you'd back this with Redis/Upstash.
 */
interface Bucket {
  count: number;
  resetAt: number;
}

const buckets = new Map<string, Bucket>();

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSec: number;
}

export function rateLimit(
  scope: string,
  key: string,
  max: number,
  windowMs: number,
): RateLimitResult {
  const id = `${scope}:${key}`;
  const now = Date.now();
  let b = buckets.get(id);
  if (!b || b.resetAt <= now) {
    b = { count: 0, resetAt: now + windowMs };
    buckets.set(id, b);
  }
  if (b.count >= max) {
    return { allowed: false, remaining: 0, retryAfterSec: Math.ceil((b.resetAt - now) / 1000) };
  }
  b.count += 1;
  return { allowed: true, remaining: max - b.count, retryAfterSec: 0 };
}

/** Key helper that prefers a stable identifier, falling back to IP. */
export function clientKey(req: RequestLike, fallback: string): string {
  const auth = (req as { user?: { id?: string } }).user;
  if (auth?.id) return `u:${auth.id}`;
  const ip =
    (req.headers["x-forwarded-for"] as string | undefined)?.split(",")[0]?.trim() ||
    (req as { ip?: string }).ip ||
    fallback;
  return `ip:${ip}`;
}

interface RequestLike {
  headers: Record<string, string | string[] | undefined>;
  ip?: string;
  user?: { id?: string };
}
