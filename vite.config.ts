import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import path from "node:path";

// Vite builds the SPA into dist/. On Vercel, static files from dist/ are served
// automatically and api/* become serverless functions. In local/dev/test we also
// run the Express server (api/server.ts) which serves dist/ + the /api routes.
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "src"),
    },
  },
  build: {
    outDir: "dist",
    sourcemap: false,
    chunkSizeWarningLimit: 1500,
    rollupOptions: {
      output: {
        manualChunks: {
          three: ["three", "@react-three/fiber", "@react-three/drei"],
          charts: ["recharts"],
          vendor: ["react", "react-dom", "react-router-dom", "framer-motion", "@tanstack/react-query"],
        },
      },
    },
  },
  server: {
    host: "0.0.0.0",
    proxy: {
      "/api": {
        target: process.env.VAULTDROP_API_TARGET || "http://localhost:3000",
        changeOrigin: true,
      },
    },
  },
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./tests/setup.ts"],
    include: ["tests/**/*.test.ts", "tests/**/*.test.tsx"],
    exclude: ["node_modules", "dist", "dist-api", ".vercel", "tests/e2e/**"],
    coverage: {
      provider: "v8",
      include: ["api/**/*.ts", "src/**/*.{ts,tsx}"],
    },
  },
});
