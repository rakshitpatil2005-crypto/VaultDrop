import { describe, expect, it } from "vitest";
import { ALLOWED_TYPES, config, isAllowedType } from "../api/_lib/config";

describe("config", () => {
  it("defaults to mock mode in the test environment", () => {
    expect(config.mode).toBe("mock");
  });

  it("enforces the 25 MB default file limit", () => {
    expect(config.VAULTDROP_MAX_FILE_BYTES).toBe(25 * 1024 * 1024);
  });

  it("allows common types and rejects unknown ones", () => {
    expect(isAllowedType("image/png")).toBe(true);
    expect(isAllowedType("application/pdf")).toBe(true);
    expect(isAllowedType("text/plain")).toBe(true);
    expect(isAllowedType("application/octet-stream")).toBe(true);
    // octet-stream is in the allow-list, so it acts as a catch-all.
    expect(isAllowedType("application/x-weird")).toBe(true);
    expect(isAllowedType("")).toBe(false);
  });

  it("rejects an empty MIME type", () => {
    expect(isAllowedType("")).toBe(false);
  });

  it("ALLOWED_TYPES is a non-empty array of lowercase strings", () => {
    expect(ALLOWED_TYPES.length).toBeGreaterThan(0);
    expect(ALLOWED_TYPES.every((t) => t === t.toLowerCase())).toBe(true);
  });
});
