import { execFileSync } from "node:child_process";
import path from "node:path";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

/**
 * Resolve the API server URL for local development.
 *
 * Priority:
 *   1. Explicit VITE_API_URL in .env / environment
 *   2. `portless get api.berryon` (auto-detects worktree prefix)
 *   3. Fallback to http://localhost:3060
 */
function resolveApiUrl(): string {
  if (process.env.VITE_API_URL) return process.env.VITE_API_URL;

  try {
    const url = execFileSync("portless", ["get", "api.berryon"], {
      encoding: "utf-8",
      timeout: 3000,
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
    if (url) return url;
  } catch {
    // portless not installed or proxy not running — use fallback
  }

  return "http://localhost:3060";
}

const apiUrl = resolveApiUrl();

// Expose derived VITE_API_URL to client code via import.meta.env
if (!process.env.VITE_API_URL) {
  process.env.VITE_API_URL = apiUrl;
}

export default defineConfig({
  plugins: [
    react(),
    {
      name: "portless-url",
      configureServer() {
        if (process.env.PORTLESS_URL) {
          console.log(`\n  ➜  Portless: ${process.env.PORTLESS_URL}\n`);
        }
      },
    },
  ],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
      "@repo/api/client": path.resolve(__dirname, "../api/src/client.ts"),
      "@repo/api": path.resolve(__dirname, "../api/src/index.ts"),
      "@repo/shared": path.resolve(__dirname, "../../packages/shared/src/index.ts"),
    },
  },
  server: {
    // Port is injected by portless via --port flag; fallback to 5174 for non-portless use
    port: Number(process.env.PORT) || 5174,
    proxy: {
      "/api": {
        target: apiUrl,
        changeOrigin: true,
        ws: true,
      },
    },
  },
});
