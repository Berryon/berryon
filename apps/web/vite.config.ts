import { execFileSync } from "node:child_process";
import path from "node:path";
import { sentryVitePlugin } from "@sentry/vite-plugin";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import {
  handleSentrySourcemapUploadError,
  resolveSentryRelease,
  shouldUploadSentrySourcemaps,
} from "./src/lib/sentry-build";

/**
 * Resolve the API server URL for local development.
 *
 * Priority:
 *   1. Explicit VITE_API_URL in .env / environment
 *   2. Derive from PORTLESS_URL (injected by portless run) - handles worktrees correctly
 *   3. `portless get api.berryon` (only works for main worktree)
 *   4. Fallback to http://localhost:3060
 */
function resolveApiUrl(): string {
  if (process.env.VITE_API_URL) return process.env.VITE_API_URL;

  // When running under portless, derive API URL from the web's PORTLESS_URL
  // e.g. "http://berryon.localhost:1355" -> "http://api.berryon.localhost:1355"
  // e.g. "http://fix-ui.berryon.localhost:1355" -> "http://fix-ui.api.berryon.localhost:1355"
  const portlessUrl = process.env.PORTLESS_URL;
  if (portlessUrl) {
    try {
      const url = new URL(portlessUrl);
      const parts = url.hostname.split(".");
      // berryon.localhost -> api.berryon.localhost
      // fix-ui.berryon.localhost -> fix-ui.api.berryon.localhost
      if (parts[0] === "berryon") {
        parts.unshift("api");
      } else {
        // worktree prefix exists, insert "api" after it
        parts.splice(1, 0, "api");
      }
      url.hostname = parts.join(".");
      return url.origin;
    } catch {
      // Invalid URL, fall through
    }
  }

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

function resolveAppVersion(): string {
  if (process.env.VITE_APP_VERSION) return process.env.VITE_APP_VERSION;

  try {
    return execFileSync("git", ["rev-parse", "--short", "HEAD"], {
      encoding: "utf-8",
      timeout: 3000,
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
  } catch {
    return "dev";
  }
}

const appVersion = resolveAppVersion();

// Expose derived VITE_API_URL to client code via import.meta.env
if (!process.env.VITE_API_URL) {
  process.env.VITE_API_URL = apiUrl;
}

function getSentryPlugins(sentrySourcemapsEnabled: boolean) {
  if (!sentrySourcemapsEnabled) return [];

  return [
    sentryVitePlugin({
      org: process.env.SENTRY_ORG,
      project: process.env.SENTRY_PROJECT,
      authToken: process.env.SENTRY_AUTH_TOKEN,
      release: {
        name: resolveSentryRelease(appVersion),
      },
      sourcemaps: {
        filesToDeleteAfterUpload: "dist/**/*.map",
      },
      telemetry: false,
      errorHandler: handleSentrySourcemapUploadError,
    }),
  ];
}

export default defineConfig(({ command }) => {
  const sentrySourcemapsEnabled = shouldUploadSentrySourcemaps(command, process.env);

  return {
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
      {
        name: "app-version-manifest",
        generateBundle() {
          this.emitFile({
            type: "asset",
            fileName: "version.json",
            source: `${JSON.stringify(
              {
                version: appVersion,
                commit: appVersion,
                builtAt: new Date().toISOString(),
              },
              null,
              2,
            )}\n`,
          });
        },
      },
      ...getSentryPlugins(sentrySourcemapsEnabled),
    ],
    build: {
      sourcemap: sentrySourcemapsEnabled,
    },
    define: {
      __APP_VERSION__: JSON.stringify(appVersion),
    },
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
  };
});
