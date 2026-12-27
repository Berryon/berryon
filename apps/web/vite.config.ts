import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { reactRouter } from "@react-router/dev/vite";
import { sentryVitePlugin } from "@sentry/vite-plugin";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";
import { buildAssetFileName } from "./src/lib/build-assets.ts";
import {
  handleSentrySourcemapUploadError,
  loadSentryBuildEnv,
  resolveSentryRelease,
  shouldUploadSentrySourcemaps,
} from "./src/lib/sentry-build.ts";

/**
 * Local API URL priority: VITE_API_URL from env, API derived from PORTLESS_URL for worktrees,
 * portless get api.berryon for the main worktree, then http://localhost:3060.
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

// Generated once per build and embedded in both the bundle and version.json.
const builtAt = new Date().toISOString();
const appVersion = builtAt;
const webAssetBaseUrl = process.env.WEB_ASSET_BASE_URL?.trim();
const assetBase = webAssetBaseUrl
  ? new URL(webAssetBaseUrl.endsWith("/") ? webAssetBaseUrl : `${webAssetBaseUrl}/`)
  : undefined;
if (assetBase && assetBase.protocol !== "https:") {
  throw new Error("WEB_ASSET_BASE_URL must use HTTPS");
}

function getSentryPlugins(
  sentrySourcemapsEnabled: boolean,
  sentryBuildEnv: Record<string, string | undefined>,
) {
  if (!sentrySourcemapsEnabled) return [];

  return [
    sentryVitePlugin({
      org: sentryBuildEnv.SENTRY_ORG,
      project: sentryBuildEnv.SENTRY_PROJECT,
      authToken: sentryBuildEnv.SENTRY_AUTH_TOKEN,
      release: {
        name: resolveSentryRelease(appVersion),
      },
      sourcemaps: {
        filesToDeleteAfterUpload: "build/client/**/*.map",
      },
      telemetry: false,
      errorHandler: handleSentrySourcemapUploadError,
    }),
  ];
}

export default defineConfig(({ command, mode }) => {
  const apiUrl = command === "serve" ? resolveApiUrl() : undefined;
  const devS3Endpoint = "http://127.0.0.1:9005";
  const devS3Bucket = "berryon-media";
  if (apiUrl && !process.env.VITE_API_URL) process.env.VITE_API_URL = apiUrl;
  const sentryBuildEnv = loadSentryBuildEnv(mode, import.meta.dirname);
  const sentrySourcemapsEnabled = shouldUploadSentrySourcemaps(command, sentryBuildEnv);
  const cloudRequestIntegrityPath = path.resolve(
    import.meta.dirname,
    "src/lib/request-integrity.cloud.ts",
  );
  const defaultRequestIntegrityPath = path.resolve(
    import.meta.dirname,
    "src/lib/request-integrity.ts",
  );

  return {
    // React Router uses Vite's base for its route manifest as well as HTML assets.
    base: command === "build" ? (assetBase?.href ?? "/") : "/",
    experimental: {
      // Public files stay on the production host; only generated bundles are
      // published to R2.
      renderBuiltUrl: (filename, { type }) => (type === "public" ? `/${filename}` : undefined),
    },
    plugins: [
      ...(existsSync(cloudRequestIntegrityPath)
        ? [
            {
              name: "resolve-cloud-request-integrity",
              enforce: "pre" as const,
              async resolveId(
                this: {
                  resolve: (
                    source: string,
                    importer?: string,
                    options?: { skipSelf?: boolean },
                  ) => Promise<{ id: string } | null>;
                },
                source: string,
                importer?: string,
              ) {
                if (importer === cloudRequestIntegrityPath) return null;
                if (
                  !source.includes("request-integrity") ||
                  source.includes("request-integrity.cloud")
                ) {
                  return null;
                }
                const resolved = await this.resolve(source, importer, { skipSelf: true });
                if (resolved && path.resolve(resolved.id) === defaultRequestIntegrityPath) {
                  return cloudRequestIntegrityPath;
                }
                return null;
              },
            },
          ]
        : []),
      {
        name: "precompute-marketing-asset-hashes",
        apply: "build",
        enforce: "pre",
        load: {
          filter: { id: /\/site\/lib\/marketing-asset-hashes\.ts$/ },
          async handler() {
            // Compute the index in Node to keep the original metadata out of the image component.
            const { marketingAssetHashes } = await import(
              "./src/site/lib/marketing-asset-hashes.ts"
            );
            return `export const marketingAssetHashes = ${JSON.stringify(marketingAssetHashes)};`;
          },
        },
      },
      {
        name: "precompute-home-tool-discovery",
        apply: "build",
        enforce: "pre",
        load: {
          filter: { id: /\/site\/data\/home-tool-discovery\.ts$/ },
          handler() {
            // Precompute the 18 homepage discovery cards via tsx (handles workspace .ts imports)
            // so `/` never bundles the 470+ KB full tool/example catalog.
            const serialized = execFileSync(
              process.execPath,
              [
                "--import",
                "tsx",
                "-e",
                'import { homeToolDiscoveryData } from "./src/site/data/home-tool-discovery.ts"; process.stdout.write(JSON.stringify(homeToolDiscoveryData));',
              ],
              { cwd: import.meta.dirname, encoding: "utf-8", maxBuffer: 4 * 1024 * 1024 },
            );
            return [
              `export const homeToolDiscoveryData = ${serialized};`,
              "export function getPrecomputedHomeDiscoveryTools(locale, category) {",
              "  const bucket = homeToolDiscoveryData[locale];",
              "  return category ? bucket[category] : bucket.featured;",
              "}",
            ].join("\n");
          },
        },
      },
      tailwindcss(),
      reactRouter(),
      {
        name: "portless-url",
        configureServer() {
          if (process.env.PORTLESS_URL) {
            console.log(`\n  ➜  Portless: ${process.env.PORTLESS_URL}\n`);
          }
        },
      },
      {
        name: "prerender-ssr-warmup",
        async configurePreviewServer(server) {
          if (process.env.IS_RR_BUILD_REQUEST !== "yes") return;

          // Load the server bundle before prerender requests can hit its HTTP timeout.
          const entry = path.resolve(
            server.config.root,
            server.config.environments.ssr.build.outDir,
            "index.js",
          );
          await import(pathToFileURL(entry).href);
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
                builtAt,
              },
              null,
              2,
            )}\n`,
          });
        },
      },
      ...getSentryPlugins(sentrySourcemapsEnabled, sentryBuildEnv),
    ],
    build: {
      sourcemap: sentrySourcemapsEnabled,
      rolldownOptions: {
        output: {
          assetFileNames: buildAssetFileName,
        },
      },
    },
    environments: {
      client: {
        build: {
          rolldownOptions: {
            output: {
              assetFileNames: buildAssetFileName,
              codeSplitting: {
                // Coalesce <20 KB micro-chunks (icons, small helpers) into fewer HTTP/2 chunks
                // with stronger gzip dictionaries while preserving engine isolation below.
                minSize: 20_000,
                groups: [
                  // Core React/Router runtime (shared by every route, long-term immutable cache).
                  {
                    name: "react-vendor",
                    test: /node_modules[\\/](?:react|react-dom|react-router|scheduler|react-i18next|i18next)[\\/]/,
                    priority: 80,
                  },
                  // Radix UI & Floating UI are shared by tldraw, node-flow, and public pages;
                  // claiming them at priority 65 prevents tldraw from absorbing them into its chunk.
                  {
                    name: "radix-ui",
                    test: /node_modules[\\/](?:@radix-ui|@floating-ui|aria-hidden|react-remove-scroll|react-style-singleton|use-callback-ref|use-sidecar|get-nonce)[\\/]/,
                    priority: 65,
                  },
                  // Strictly isolate heavy leaf/lazy packages so unrelated routes (e.g. node-flow
                  // vs tldraw, marketing vs canvas) never pull each other's engines.
                  {
                    name: "sentry",
                    test: /node_modules[\\/]@sentry[\\/]/,
                    priority: 60,
                  },
                  {
                    name: "motion",
                    test: /node_modules[\\/](?:framer-motion|motion-dom|motion-utils)[\\/]/,
                    priority: 55,
                  },
                  {
                    name: "shaders",
                    test: /node_modules[\\/]@paper-design[\\/]/,
                    priority: 55,
                  },
                  {
                    name: "markdown",
                    test: /node_modules[\\/](?:react-markdown|remark-|rehype-|mdast-|micromark|unist-|hast-|vfile|property-information|space-separated-tokens|comma-separated-tokens|decode-named-character-reference|character-entities|ccount|escape-string-regexp|markdown-table|longest-streak|zwitch|devlop|trim-lines|stringify-entities|html-url-attributes)[\\/]/,
                    priority: 55,
                  },
                  {
                    name: "tiptap",
                    test: /node_modules[\\/](?:@tiptap|prosemirror-|orderedmap|rope-sequence|w3c-keyname|linkifyjs)[\\/]/,
                    priority: 55,
                  },
                  {
                    name: "tldraw",
                    test: /node_modules[\\/](?:tldraw|@tldraw)[\\/]/,
                    priority: 30,
                  },
                  {
                    name: "xyflow",
                    test: /node_modules[\\/]@xyflow[\\/]/,
                    priority: 30,
                  },
                ],
              },
            },
          },
        },
      },
    },
    define: {
      __APP_VERSION__: JSON.stringify(appVersion),
    },
    resolve: {
      alias: {
        "@": path.resolve(import.meta.dirname, "./src"),
        "@repo/api/client": path.resolve(import.meta.dirname, "../api/src/client.ts"),
        "@repo/api": path.resolve(import.meta.dirname, "../api/src/index.ts"),
        "@repo/shared": path.resolve(import.meta.dirname, "../../packages/shared/src/index.ts"),
      },
    },
    optimizeDeps: { entries: ["src/entry.client.tsx", "src/App.tsx"] },
    server: {
      // Allow loca.lt / cloudflared quick-tunnel Host headers during local review
      allowedHosts: true,
      // Port is injected by portless via --port flag; fallback to 5174 for non-portless use
      port: Number(process.env.PORT) || 5174,
      proxy: apiUrl
        ? {
            "/api": {
              target: apiUrl,
              changeOrigin: true,
              ws: true,
            },
            [`/media/${devS3Bucket}/`]: {
              target: devS3Endpoint,
              changeOrigin: false,
              rewrite: (requestPath) => requestPath.replace(/^\/media/, ""),
            },
            [`/${devS3Bucket}/`]: {
              target: devS3Endpoint,
              changeOrigin: false,
            },
          }
        : undefined,
    },
    preview: {
      host: "127.0.0.1",
    },
  };
});
