// Builds the Express API the way Vercel will: a single bundled CommonJS
// serverless function at dist-api/server.cjs. Platform: node. Packages stay
// external (installed in node_modules), so it loads in plain Node too.
import { build } from "esbuild";
import { existsSync, rmSync } from "node:fs";

const outDir = "dist-api";
const outfile = `${outDir}/index.cjs`;

if (existsSync(outDir)) rmSync(outDir, { recursive: true, force: true });

await build({
  entryPoints: ["api/index.ts"],
  bundle: true,
  platform: "node",
  target: "node20",
  format: "cjs",
  outfile,
  packages: "external",
  sourcemap: false,
  minify: false,
  logLevel: "info",
});

console.log(`[vaultdrop] API built to ${outfile}`);
