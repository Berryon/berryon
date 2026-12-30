import { createReadStream, existsSync } from "node:fs";
import { stat } from "node:fs/promises";
import http from "node:http";
import type net from "node:net";
import path from "node:path";
import { Readable } from "node:stream";
import { fileURLToPath } from "node:url";
import { getRequestListener } from "@hono/node-server";
import { Hono } from "hono";
import { closeDatabase, initDatabase } from "./db";
import { runMigrations } from "./db/migrate";
import {
  desktopAiStatus,
  desktopRoute,
  setDesktopCloudSession,
  withDesktopRoute,
} from "./lib/desktop-cloud-session";
import { createDesktopSecurityMiddleware, MIN_DESKTOP_TOKEN_LENGTH } from "./lib/desktop-security";
import { ensureLocalStorageRoot, inferMimeFromPath } from "./lib/local-storage";
import { closeRealtimeBus } from "./lib/realtime-bus";
import { DesktopWorkerControl } from "./worker/loop";

export {
  type DesktopAiSource,
  type DesktopCloudSession,
  getDesktopCloudSession,
  onDesktopAccountRejected,
  onDesktopBalanceSpent,
  onDesktopCloudSessionChange,
  setDesktopCloudSession,
} from "./lib/desktop-cloud-session";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const defaultMigrationsFolder = path.resolve(__dirname, "../drizzle");

export interface DesktopRuntimeOptions {
  dataDir: string;
  preferredPort?: number;
  betterAuthSecret: string;
  byokEncryptionKey: string;
  desktopAuthToken: string;
  webDistDir?: string;
  examplesDir?: string;
  migrationsFolder?: string;
  enableWorker?: boolean;
  allowLocalByokUrls?: boolean;
  ffmpegPath?: string;
  ffprobePath?: string;
  proxyUrl?: string;
}

export interface DesktopRuntimeHandle {
  port: number;
  origin: string;
  dataDir: string;
  mediaDir: string;
  pgdataDir: string;
  pauseWorker: () => Promise<void>;
  resumeWorker: () => void;
  shutdown: () => Promise<void>;
}

const STATIC_MIME_OVERRIDES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
  ".otf": "font/otf",
  ".wasm": "application/wasm",
  ".map": "application/json; charset=utf-8",
};

function mimeForStaticFile(filePath: string): string {
  const ext = path.extname(filePath).toLowerCase();
  return STATIC_MIME_OVERRIDES[ext] ?? inferMimeFromPath(filePath);
}

function bindLoopbackServer(
  preferredPort: number,
  handler: http.RequestListener,
): Promise<{ server: http.Server; port: number }> {
  const tryBind = (port: number) =>
    new Promise<{ server: http.Server; port: number }>((resolve, reject) => {
      const server = http.createServer(handler);
      const onError = (err: NodeJS.ErrnoException) => {
        server.off("listening", onListening);
        reject(err);
      };
      const onListening = () => {
        server.off("error", onError);
        const addr = server.address();
        const bound = typeof addr === "object" && addr ? addr.port : port;
        resolve({ server, port: bound });
      };
      server.once("error", onError);
      server.once("listening", onListening);
      server.listen(port, "127.0.0.1");
    });

  if (preferredPort > 0) {
    return tryBind(preferredPort).catch((error: NodeJS.ErrnoException) => {
      if (error.code === "EADDRINUSE" || error.code === "EACCES") {
        return tryBind(0);
      }
      throw error;
    });
  }
  return tryBind(0);
}

async function serveFileResponse(
  filePath: string,
  method: string,
  cacheControl: string,
): Promise<Response | null> {
  let info: Awaited<ReturnType<typeof stat>>;
  try {
    info = await stat(filePath);
  } catch {
    return null;
  }
  if (!info.isFile()) return null;

  const headers: Record<string, string> = {
    "Content-Type": mimeForStaticFile(filePath),
    "Content-Length": String(info.size),
    "Cache-Control": cacheControl,
    "X-Content-Type-Options": "nosniff",
  };
  if (method === "HEAD") {
    return new Response(null, { status: 200, headers });
  }
  const stream = Readable.toWeb(createReadStream(filePath)) as ReadableStream;
  return new Response(stream, { status: 200, headers });
}

function safeResolveUnder(rootDir: string, urlPath: string): string | null {
  const normalizedRoot = path.resolve(rootDir);
  const clean = urlPath.replace(/^\/+/, "");
  if (!clean || clean.includes("\0") || clean.includes("\\")) return null;
  const decoded = clean
    .split("/")
    .map((segment) => {
      try {
        return decodeURIComponent(segment);
      } catch {
        return "";
      }
    })
    .join("/");
  if (decoded.split("/").some((seg) => seg === "..")) return null;
  const target = path.resolve(normalizedRoot, decoded);
  const rel = path.relative(normalizedRoot, target);
  if (!rel || rel.startsWith("..") || path.isAbsolute(rel)) return null;
  return target;
}

function clearProxyEnvVars(): void {
  delete process.env.HTTPS_PROXY;
  delete process.env.HTTP_PROXY;
  delete process.env.ALL_PROXY;
  delete process.env.https_proxy;
  delete process.env.http_proxy;
  delete process.env.all_proxy;
}

export async function startDesktopRuntime(
  options: DesktopRuntimeOptions,
): Promise<DesktopRuntimeHandle> {
  const desktopAuthToken = options.desktopAuthToken?.trim() ?? "";
  if (desktopAuthToken.length < MIN_DESKTOP_TOKEN_LENGTH) {
    throw new Error(
      `Desktop runtime requires desktopAuthToken with at least ${MIN_DESKTOP_TOKEN_LENGTH} characters`,
    );
  }

  const dataDir = path.resolve(options.dataDir);
  const pgdataDir = path.join(dataDir, "pgdata");
  const mediaDir = path.join(dataDir, "media");

  let activeListener: http.RequestListener = (_req, res) => {
    res.statusCode = 503;
    res.end("Berryon desktop runtime is initializing");
  };
  const { server, port } = await bindLoopbackServer(options.preferredPort ?? 43117, (req, res) => {
    activeListener(req, res);
  });

  const openSockets = new Set<net.Socket>();
  server.on("connection", (socket) => {
    openSockets.add(socket);
    socket.once("close", () => {
      openSockets.delete(socket);
    });
  });

  const origin = `http://127.0.0.1:${port}`;

  try {
    process.env.BERRYON_DISABLE_AUTOSTART = "true";
    process.env.NODE_ENV = process.env.NODE_ENV === "test" ? "test" : "production";
    process.env.DESKTOP_MODE = "true";
    process.env.SELF_HOST_MODE = "true";
    process.env.SELF_HOST_LOCAL_LOGIN = "true";
    process.env.DEV_MOCK_SESSION = "false";
    process.env.DB_DRIVER = "pglite";
    process.env.PGLITE_DATA_DIR = pgdataDir;
    process.env.STORAGE_DRIVER = "fs";
    process.env.LOCAL_STORAGE_ROOT = mediaDir;
    process.env.BETTER_AUTH_SECRET = options.betterAuthSecret;
    process.env.BYOK_ENCRYPTION_KEY = options.byokEncryptionKey;
    process.env.DESKTOP_AUTH_TOKEN = desktopAuthToken;
    process.env.ALLOW_LOCAL_BYOK_URLS = options.allowLocalByokUrls ? "true" : "false";
    process.env.BETTER_AUTH_URL = origin;
    process.env.FRONTEND_URL = origin;
    process.env.S3_PRESIGN_ENDPOINT = origin;
    process.env.S3_PUBLIC_URL = `${origin}/media`;
    process.env.S3_FORCE_PATH_STYLE = "false";
    process.env.REALTIME_PG_LISTEN = "false";
    process.env.PORT = String(port);
    process.env.GENERATION_WORKER_CONCURRENCY = process.env.GENERATION_WORKER_CONCURRENCY || "2";
    process.env.FAL_PROVIDER_CONCURRENCY = process.env.FAL_PROVIDER_CONCURRENCY || "2";
    process.env.APIMART_PROVIDER_CONCURRENCY = process.env.APIMART_PROVIDER_CONCURRENCY || "2";
    process.env.GENERATION_TASK_STALE_AFTER_MS =
      process.env.GENERATION_TASK_STALE_AFTER_MS || "300000";

    if (options.ffmpegPath) {
      process.env.FFMPEG_PATH = options.ffmpegPath;
    } else {
      delete process.env.FFMPEG_PATH;
    }
    if (options.ffprobePath) {
      process.env.FFPROBE_PATH = options.ffprobePath;
    } else {
      delete process.env.FFPROBE_PATH;
    }
    if (options.proxyUrl?.trim()) {
      process.env.HTTPS_PROXY = options.proxyUrl.trim();
      process.env.HTTP_PROXY = options.proxyUrl.trim();
      const existingNoProxy = process.env.NO_PROXY || process.env.no_proxy || "";
      const mergedNoProxy = Array.from(
        new Set(
          `${existingNoProxy},127.0.0.1,localhost,::1`
            .split(",")
            .map((entry) => entry.trim())
            .filter(Boolean),
        ),
      ).join(",");
      process.env.NO_PROXY = mergedNoProxy;
      process.env.no_proxy = mergedNoProxy;
    } else {
      clearProxyEnvVars();
    }

    await ensureLocalStorageRoot();
    await initDatabase();
    await runMigrations({
      migrationsFolder: options.migrationsFolder ?? defaultMigrationsFolder,
    });

    const [
      { default: apiApp },
      { initializeAuthAdminUserIds },
      { startWorker },
      { closeMastraQuestionStorage },
      { recoverAgentQuestions },
      { cleanupAbandonedMediaUploads },
      { getDefaultR2Service },
      { startFlowSweep, reclaimDesktopFlowLeases },
      { startDeliverableSweep },
    ] = await Promise.all([
      import("./index"),
      import("./auth-admin-ids"),
      import("./worker"),
      import("./routes/agent/mastra-question-storage"),
      import("./routes/agent/question-continuation"),
      import("./lib/media-upload-cleanup"),
      import("./middleware/services"),
      import("./lib/flow-runs"),
      import("./routes/agent/deliverables/continuation"),
    ]);

    await initializeAuthAdminUserIds();

    const hostApp = new Hono();
    hostApp.use("*", createDesktopSecurityMiddleware());

    hostApp.use("/api/*", (_c, next) => withDesktopRoute(desktopRoute(), next));
    hostApp.get("/api/desktop/ai-status", (c) => {
      c.header("Cache-Control", "no-store");
      return c.json(desktopAiStatus());
    });
    hostApp.all("/api/*", (c) => apiApp.fetch(c.req.raw));
    hostApp.all("/media/*", (c) => apiApp.fetch(c.req.raw));
    hostApp.all("/media", (c) => apiApp.fetch(c.req.raw));
    hostApp.all("/__health", (c) => apiApp.fetch(c.req.raw));
    hostApp.all("/__ready", (c) => apiApp.fetch(c.req.raw));
    hostApp.all("/internal/*", (c) => apiApp.fetch(c.req.raw));

    const examplesDir = options.examplesDir ? path.resolve(options.examplesDir) : undefined;
    const webDistDir = options.webDistDir ? path.resolve(options.webDistDir) : undefined;

    if (examplesDir && existsSync(examplesDir)) {
      hostApp.on(["GET", "HEAD"], "/examples/*", async (c, next) => {
        const subPath = c.req.path.replace(/^\/examples\/?/, "") || "index.html";
        const direct = safeResolveUnder(examplesDir, subPath);
        if (direct) {
          const res = await serveFileResponse(direct, c.req.method, "no-cache");
          if (res) return res;
          const indexRes = await serveFileResponse(
            path.join(direct, "index.html"),
            c.req.method,
            "no-cache",
          );
          if (indexRes) return indexRes;
        }
        return next();
      });
      hostApp.on(["GET", "HEAD"], "/examples", async (c) => {
        const res = await serveFileResponse(
          path.join(examplesDir, "index.html"),
          c.req.method,
          "no-cache",
        );
        return res ?? c.notFound();
      });
    }

    if (webDistDir && existsSync(webDistDir)) {
      const spaFallback = existsSync(path.join(webDistDir, "__spa-fallback.html"))
        ? path.join(webDistDir, "__spa-fallback.html")
        : path.join(webDistDir, "index.html");

      hostApp.on(["GET", "HEAD"], "*", async (c) => {
        const reqPath = c.req.path;
        const baseName = path.basename(reqPath);
        if (baseName.startsWith("_") && baseName.endsWith(".caddy")) {
          return c.notFound();
        }
        const isImmutable = reqPath.startsWith("/assets/") || reqPath.startsWith("/fonts/");
        const cacheControl =
          reqPath === "/version.json"
            ? "no-store"
            : isImmutable
              ? "public, max-age=31536000, immutable"
              : "no-cache";

        if (reqPath !== "/") {
          const candidate = safeResolveUnder(webDistDir, reqPath);
          if (candidate) {
            const direct = await serveFileResponse(candidate, c.req.method, cacheControl);
            if (direct) return direct;
            const nestedIndex = await serveFileResponse(
              path.join(candidate, "index.html"),
              c.req.method,
              "no-cache",
            );
            if (nestedIndex) return nestedIndex;
          }
        }

        const fallback = await serveFileResponse(spaFallback, c.req.method, "no-cache");
        return fallback ?? c.notFound();
      });
    } else {
      hostApp.all("*", (c) => apiApp.fetch(c.req.raw));
    }

    activeListener = getRequestListener(hostApp.fetch);

    const shutdownController = new AbortController();
    const shouldRunWorker = options.enableWorker ?? true;
    let closed = false;
    let desiredRunning = shouldRunWorker;
    const desktopControl = new DesktopWorkerControl();
    let activeRun: Promise<void> | null = null;
    let restartTimer: ReturnType<typeof setTimeout> | null = null;
    let questionRecoveryInFlight: Promise<void> | null = null;
    let uploadCleanupInFlight: Promise<unknown> | null = null;

    const triggerQuestionRecovery = () => {
      if (closed || !desiredRunning || questionRecoveryInFlight) return;
      questionRecoveryInFlight = recoverAgentQuestions()
        .catch((error) => {
          console.error("[Desktop Maintenance] Question recovery failed:", error);
        })
        .finally(() => {
          questionRecoveryInFlight = null;
        });
    };

    const triggerUploadCleanup = () => {
      if (closed || uploadCleanupInFlight) return;
      const r2Service = getDefaultR2Service();
      if (!r2Service.isConfigured()) return;
      uploadCleanupInFlight = cleanupAbandonedMediaUploads(r2Service)
        .catch((error) => {
          console.error("[Desktop Maintenance] Abandoned upload cleanup failed:", error);
        })
        .finally(() => {
          uploadCleanupInFlight = null;
        });
    };

    const clearRestartTimer = () => {
      if (restartTimer) {
        clearTimeout(restartTimer);
        restartTimer = null;
      }
    };

    const scheduleRestart = () => {
      if (closed || !desiredRunning || restartTimer) return;
      restartTimer = setTimeout(() => {
        restartTimer = null;
        reconcileWorker();
      }, 1000);
      restartTimer.unref();
    };

    const reconcileWorker = () => {
      if (closed || !shouldRunWorker || !desiredRunning || activeRun) return;
      clearRestartTimer();
      let failed = false;
      activeRun = startWorker(
        {
          DB_DRIVER: "pglite",
          NODE_ENV: process.env.NODE_ENV ?? "production",
          STORAGE_DRIVER: "fs",
          LOCAL_STORAGE_ROOT: mediaDir,
          GENERATION_WORKER_CONCURRENCY: process.env.GENERATION_WORKER_CONCURRENCY,
          GENERATION_WORKER_POLL_INTERVAL_MS: process.env.GENERATION_WORKER_POLL_INTERVAL_MS,
          GENERATION_TASK_HEARTBEAT_INTERVAL_MS: process.env.GENERATION_TASK_HEARTBEAT_INTERVAL_MS,
          FAL_PROVIDER_CONCURRENCY: process.env.FAL_PROVIDER_CONCURRENCY,
          APIMART_PROVIDER_CONCURRENCY: process.env.APIMART_PROVIDER_CONCURRENCY,
          GENERATION_TASK_STALE_AFTER_MS: process.env.GENERATION_TASK_STALE_AFTER_MS,
        },
        {
          desktopControl,
          signal: shutdownController.signal,
          shutdownSignal: shutdownController.signal,
          closeDbOnExit: false,
          registerSignalHandlers: false,
        },
      )
        .catch((error) => {
          failed = true;
          console.error("[Desktop Worker] Error:", error);
        })
        .finally(() => {
          activeRun = null;
          if (!closed && desiredRunning) {
            if (failed) {
              scheduleRestart();
            } else {
              reconcileWorker();
            }
          }
        });
    };

    if (shouldRunWorker) await reclaimDesktopFlowLeases();
    const flowSweep = shouldRunWorker ? startFlowSweep() : undefined;
    const deliverables =
      shouldRunWorker && process.env.AGENT_DELIVERABLE_SKILLS_ENABLED === "true"
        ? startDeliverableSweep(() => desiredRunning && !closed)
        : undefined;

    const pauseWorker = async () => {
      desiredRunning = false;
      clearRestartTimer();
      await Promise.all([desktopControl.pause(), flowSweep?.pause()]);
    };

    const resumeWorker = () => {
      if (closed || !shouldRunWorker) return;
      desiredRunning = true;
      desktopControl.resume();
      flowSweep?.resume();
      reconcileWorker();
      triggerQuestionRecovery();
    };

    const questionRecoveryTimer = shouldRunWorker
      ? setInterval(triggerQuestionRecovery, 30_000)
      : null;
    questionRecoveryTimer?.unref();
    const uploadCleanupTimer = shouldRunWorker
      ? setInterval(triggerUploadCleanup, 60 * 60 * 1000)
      : null;
    uploadCleanupTimer?.unref();

    reconcileWorker();
    if (shouldRunWorker) {
      triggerQuestionRecovery();
    }

    const shutdown = async () => {
      if (closed) return;
      closed = true;
      setDesktopCloudSession(null);
      clearRestartTimer();
      if (questionRecoveryTimer) clearInterval(questionRecoveryTimer);
      if (deliverables) clearInterval(deliverables);
      if (uploadCleanupTimer) clearInterval(uploadCleanupTimer);
      shutdownController.abort();
      desktopControl.resume();
      await Promise.all([activeRun, flowSweep?.()]);
      server.closeIdleConnections?.();
      await new Promise<void>((resolve) => {
        const forceTimer = setTimeout(() => {
          server.closeAllConnections?.();
          for (const socket of openSockets) {
            socket.destroy();
          }
          resolve();
        }, 1500);
        forceTimer.unref();
        server.close(() => {
          clearTimeout(forceTimer);
          resolve();
        });
      });
      await Promise.all([closeRealtimeBus(), closeMastraQuestionStorage(), closeDatabase()]);
    };

    return {
      port,
      origin,
      dataDir,
      mediaDir,
      pgdataDir,
      pauseWorker,
      resumeWorker,
      shutdown,
    };
  } catch (error) {
    await new Promise<void>((resolve) => {
      server.closeAllConnections?.();
      for (const socket of openSockets) {
        socket.destroy();
      }
      server.close(() => resolve());
    });
    throw error;
  }
}
