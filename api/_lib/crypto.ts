import { randomBytes, scrypt, timingSafeEqual, createHash } from "node:crypto";
import { sign as signCookie, unsign as unsignCookie } from "cookie-signature";

const SCRYPT_KEYLEN = 64;
const SCRYPT_COST = 16384; // N
const SCRYPT_BLOCK = 8; // r
const SCRYPT_PARALLEL = 1; // p

function scryptPromise(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, SCRYPT_KEYLEN, {
      N: SCRYPT_COST,
      r: SCRYPT_BLOCK,
      p: SCRYPT_PARALLEL,
      maxmem: 64 * 1024 * 1024,
    }, (err, derived) => (err ? reject(err) : resolve(derived)));
  });
}

/** Hash a user account password with scrypt. Format: scrypt$N$r$p$salt$hash (base64). */
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const derived = await scryptPromise(password, salt);
  return [
    "scrypt",
    SCRYPT_COST,
    SCRYPT_BLOCK,
    SCRYPT_PARALLEL,
    salt.toString("base64"),
    derived.toString("base64"),
  ].join("$");
}

/** Verify a user account password against a scrypt hash. Constant-time. */
export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const parts = stored.split("$");
  if (parts.length !== 6 || parts[0] !== "scrypt") return false;
  const N = Number(parts[1]);
  const r = Number(parts[2]);
  const p = Number(parts[3]);
  const salt = Buffer.from(parts[4], "base64");
  const expected = Buffer.from(parts[5], "base64");
  if (!Number.isFinite(N) || !Number.isFinite(r) || !Number.isFinite(p)) return false;
  if (salt.length === 0 || expected.length === 0) return false;
  try {
    const derived = await scryptPromise(password, salt);
    return derived.length === expected.length && timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

/** SHA-256 of a raw token/value. We only ever store this hash. */
export function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

/** Generate a high-entropy random token (used in share links). */
export function generateToken(bytes = 32): string {
  return randomBytes(bytes).toString("base64url");
}

/**
 * Hash a *link* password. Link passwords are independent of account passwords
 * and only the hash is stored; verification is constant-time.
 */
export function hashLinkPassword(password: string): string {
  return sha256(`link-pw:${password}`);
}

export function verifyLinkPassword(password: string, hash: string): boolean {
  const a = Buffer.from(hashLinkPassword(password));
  const b = Buffer.from(hash);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Sign a cookie value with the app secret (cookie-signature format). */
export function signCookieValue(value: string, secret: string): string {
  return signCookie(value, secret);
}

/** Verify + return a signed cookie value, or false. */
export function unsignCookieValue(signed: string, secret: string): string | false {
  try {
    return unsignCookie(signed, secret);
  } catch {
    return false;
  }
}

export function randomId(prefix = ""): string {
  return prefix + randomBytes(9).toString("base64url");
}
