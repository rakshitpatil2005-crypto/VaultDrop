// Runs `prisma generate`. The generated client is only required for the real
// Supabase deployment path — mock/dev/CI/test run fully in-memory and never load
// @prisma/client. If generation fails in an environment that doesn't need the
// client (mock/dev/CI without the engine host reachable), print a clear warning
// and continue so the build/typecheck/tests still pass. On Vercel the generated
// client is required at runtime, so a failed generation must FAIL the build
// rather than silently produce a deployment that breaks when Prisma is loaded.
import { execSync } from "node:child_process";

const onVercel = Boolean(process.env.VERCEL);

try {
  execSync("npx prisma generate", { stdio: "inherit", env: process.env });
  console.log("[vaultdrop] prisma client generated.");
} catch {
  if (onVercel) {
    console.error(
      "[vaultdrop] ERROR: `prisma generate` failed on Vercel. The generated client is\n" +
        "           required for the Supabase deployment path; failing the build so the\n" +
        "           deployment is not silently broken.",
    );
    process.exit(1);
  }
  console.warn(
    "[vaultdrop] WARNING: `prisma generate` did not complete. The generated client is only\n" +
      "           required for the Supabase deployment path. Mock/dev/CI/test modes run\n" +
      "           without it. On Vercel it runs automatically during build and must succeed.",
  );
}
