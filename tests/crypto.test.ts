import { describe, expect, it } from "vitest";
import {
  generateToken,
  hashLinkPassword,
  hashPassword,
  sha256,
  signCookieValue,
  unsignCookieValue,
  verifyLinkPassword,
  verifyPassword,
} from "../api/_lib/crypto";

describe("crypto", () => {
  it("hashes and verifies account passwords with scrypt", async () => {
    const hash = await hashPassword("correct horse battery staple");
    expect(hash.startsWith("scrypt$")).toBe(true);
    expect(await verifyPassword("correct horse battery staple", hash)).toBe(true);
    expect(await verifyPassword("wrong password", hash)).toBe(false);
  });

  it("produces different hashes for the same password (random salt)", async () => {
    const a = await hashPassword("same");
    const b = await hashPassword("same");
    expect(a).not.toBe(b);
    expect(await verifyPassword("same", a)).toBe(true);
    expect(await verifyPassword("same", b)).toBe(true);
  });

  it("hashes link passwords deterministically and verifies constant-time", () => {
    const h = hashLinkPassword("secret");
    expect(h).toBe(hashLinkPassword("secret"));
    expect(verifyLinkPassword("secret", h)).toBe(true);
    expect(verifyLinkPassword("nope", h)).toBe(false);
  });

  it("generates unique, url-safe tokens", () => {
    const tokens = new Set(Array.from({ length: 100 }, () => generateToken(32)));
    expect(tokens.size).toBe(100);
    expect(generateToken(32)).toMatch(/^[A-Za-z0-9_-]+$/);
  });

  it("sha256 is stable and hex", () => {
    expect(sha256("abc")).toBe(sha256("abc"));
    expect(sha256("abc")).toMatch(/^[0-9a-f]{64}$/);
    expect(sha256("abc")).not.toBe(sha256("abd"));
  });

  it("signs and verifies cookie values", () => {
    const signed = signCookieValue("user-123", "super-secret-key");
    const verified = unsignCookieValue(signed, "super-secret-key");
    expect(verified).toBe("user-123");
    expect(unsignCookieValue(signed, "wrong-key")).toBe(false);
    expect(unsignCookieValue("not-signed", "super-secret-key")).toBe(false);
  });
});
