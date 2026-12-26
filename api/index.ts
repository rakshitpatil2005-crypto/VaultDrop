import { createApp } from "./_lib/app";
import { config } from "./_lib/config";

const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || "0.0.0.0";

// Static assets are only present when running the built SPA (local `npm start`
// or a long-running preview). On Vercel the SPA is served by the platform, so
// we just export the app for the serverless handler.
const isServerless = Boolean(process.env.VERCEL);

export const app = createApp({
  serveStatic: !isServerless,
  staticDir: process.env.VAULTDROP_STATIC_DIR || "dist",
});

const handler = (req: unknown, res: unknown, next: unknown) =>
  app(req as never, res as never, next as never);

// Vercel Node serverless entrypoint (default).
export default handler;

// Local / preview server.
if (!isServerless && typeof require !== "undefined" && require.main === module) {
  app.listen(PORT, HOST, () => {
    console.log(`[vaultdrop] API listening on http://${HOST}:${PORT} (mode=${config.mode})`);
  });
}
