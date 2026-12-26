import { afterEach, beforeEach, vi } from "vitest";
import { setRepoForTesting } from "../api/_lib/db";
import { MemoryRepo } from "../api/_lib/repo-memory";
import { getMemoryStorage } from "../api/_lib/storage";

// Each test starts with a fresh in-memory repository and storage.
beforeEach(() => {
  setRepoForTesting(new MemoryRepo());
  const mem = getMemoryStorage();
  if (mem) mem.reset();
});

afterEach(() => {
  vi.restoreAllMocks();
  setRepoForTesting(null);
});
