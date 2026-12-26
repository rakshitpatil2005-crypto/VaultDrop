// Runs `prisma generate`. The generated client is only required for the real
// Supabase deployment path — mock/dev/CI/test run fully in-memory and never load
// @prisma/client. If generation fails (e.g. the engine binary host is not
// reachable from a restricted environment), print a clear warning and continue,
// so the build/typecheck/tests still pass. On Vercel (and normal CI) prisma.sh
// is reachable and generation succeeds silently.
import { execSync } from "node:child_process";

try {
  execSync("npx prisma generate", { stdio: "inherit", env: process.env });
  console.log("[vaultdrop] prisma client generated.");
} catch {
  console.warn(
    "[vaultdrop] WARNING: `prisma generate` did not complete. The generated client is only\n" +
      "           required for the Supabase deployment path. Mock/dev/CI/test modes run\n" +
      "           without it. On Vercel it will run automatically during build.",
  );
}
