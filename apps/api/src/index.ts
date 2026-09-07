import { serve } from "@hono/node-server";
import type { ServerType } from "@hono/node-server";
import { sentry } from "@sentry/hono/node";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { getCookie } from "hono/cookie";
import { cors } from "hono/cors";
import { auth } from "./auth";
import { initializeAuthAdminUserIds } from "./auth-admin-ids";
import { checkDatabaseHealth, closeDatabase } from "./db";
import { env } from "./env";
import { appLogger, getApiLogFilePath } from "./lib/logger";
import { cleanupAbandonedMediaUploads } from "./lib/media-upload-cleanup";
import { AUTH_IP_LIMIT, GLOBAL_IP_LIMIT, getClientIp } from "./lib/rate-limit";
import { errors } from "./lib/response";
import {
  SIGNUP_REWARD_EVENT_COOKIE,
  consumeValidPendingSignupRewardEvent,
} from "./lib/reward-event-service";
import { createAuthAdminGuard } from "./middleware/auth-admin";
import { requireGenerationClearance } from "./middleware/generation-clearance";
import { rejectBlockedIp } from "./middleware/ip-block";
import { ipRateLimit } from "./middleware/rate-limit";
import { requestLogging } from "./middleware/request-logging";
import { getDefaultR2Service } from "./middleware/services";
import { servicesMiddleware } from "./middleware/services";
import adminRoute from "./routes/admin";
import adminShowcaseRoute from "./routes/admin-showcase";
import agentRoute from "./routes/agent/index";
import aiImagesRoute from "./routes/ai-images/index";
import aiVideosRoute from "./routes/ai-videos/index";
import { assetsRoute } from "./routes/assets";
import brandBriefsRoute from "./routes/brand-briefs";
import checkoutRoute from "./routes/checkout";
import devRoute from "./routes/dev";
import exploreRoute from "./routes/explore";
import feedbackRoute from "./routes/feedback";
import generationClearanceRoute from "./routes/generation-clearance";
import generationTasksRoute from "./routes/generation-tasks";
import marketingToolsRoute from "./routes/marketing-tools";
import moodboardsRoute from "./routes/moodboards";
import ordersRoute from "./routes/orders";
import profilesRoute from "./routes/profiles";
import projectsRoute from "./routes/projects";
import referralRoute from "./routes/referral";
import signupRewardsRoute from "./routes/signup-rewards";
import userRoute from "./routes/user";
import webhooksRoute from "./routes/webhooks";
import { Sentry, isSentryConfigured } from "./sentry";

// Configure HTTP proxy for Node.js fetch (useful for local development).
// Runs here, not at file top, so the proxy env vars are read only after
// bootstrap.ts (in dev) or Zeabur (in prod) has populated process.env.
const proxyUrl =
  process.env.HTTPS_PROXY ||
  process.env.https_proxy ||
  process.env.HTTP_PROXY ||
  process.env.http_proxy ||
  process.env.ALL_PROXY ||
  process.env.all_proxy;

if (proxyUrl) {
  import("undici")
    .then(({ ProxyAgent, setGlobalDispatcher }) => {
      setGlobalDispatcher(new ProxyAgent(proxyUrl));
      appLogger.info({ hasProxyUrl: true }, "http proxy configured");
    })
    .catch(() => {
      appLogger.warn("failed to configure http proxy: undici not available");
    });
}

// CORS configuration - supports both development and production
const getAllowedOrigins = () => {
  if (env.NODE_ENV === "production") {
    const frontendUrl = env.FRONTEND_URL;
    const marketingUrl = env.MARKETING_URL;
    return [frontendUrl, marketingUrl].filter((origin): origin is string => Boolean(origin));
  }
  // Development: all localhost origins are accepted by the broad check
  // in the cors() middleware below (origin.includes("localhost")).
  // This covers both traditional ports (localhost:5174) and portless
  // domains (*.localhost, e.g. berryon.localhost).
  return [];
};

/**
 * Base Hono app with middleware
 * We use a separate base app for middleware that doesn't need type inference
 */
const baseApp = new Hono();

if (isSentryConfigured()) {
  baseApp.use("*", sentry(baseApp));
}

// Global error handler - catches unhandled errors to prevent crashes
baseApp.onError((err, c) => {
  appLogger.error({ err }, "unhandled request error");
  return c.json(
    {
      success: false,
      error: {
        message: env.NODE_ENV === "production" ? "Internal server error" : err.message,
        code: "INTERNAL_ERROR",
      },
    },
    500,
  );
});

baseApp.use("*", requestLogging());

// Global IP rate limit — first line of defense against floods on any path.
// Unauthenticated and authenticated traffic both pass through this.
baseApp.use("*", ipRateLimit("global", GLOBAL_IP_LIMIT));

baseApp.use(
  "*",
  cors({
    origin: (origin) => {
      // Allow requests with no origin (like mobile apps or Postman)
      if (!origin) return origin;

      if (origin.includes("localhost") || origin.includes("127.0.0.1")) return origin;

      const allowedOrigins = getAllowedOrigins();
      // Return the origin if it's allowed, otherwise return null
      return allowedOrigins.includes(origin) ? origin : null;
    },
    credentials: true,
  }),
);

baseApp.use("/api/*", rejectBlockedIp);

// Strict per-IP rate limit on all auth endpoints.
// Must be applied before auth.handler, otherwise Better Auth processes the
// request (and may hit the DB) before we get a chance to reject it.
baseApp.use("/api/auth/*", ipRateLimit("auth", AUTH_IP_LIMIT));
baseApp.use("/api/signup-rewards/*", ipRateLimit("signup-rewards", AUTH_IP_LIMIT));

// Production auth starts must follow the verified signup preparation flow.
baseApp.use("/api/auth/*", async (c, next) => {
  const path = c.req.path;
  const requiresSignupVerification =
    Boolean(env.TURNSTILE_SECRET_KEY) &&
    env.NODE_ENV === "production" &&
    c.req.method === "POST" &&
    (path === "/api/auth/email-otp/send-verification-otp" || path === "/api/auth/sign-in/social");

  if (requiresSignupVerification) {
    let email: string | undefined;
    if (path === "/api/auth/email-otp/send-verification-otp") {
      try {
        const body = (await c.req.raw.clone().json()) as { email?: unknown };
        if (typeof body.email !== "string" || !body.email.trim()) {
          return errors.badRequest(c, "Email is required");
        }
        email = body.email;
      } catch {
        return errors.badRequest(c, "Invalid request body");
      }
    }

    const isValid = await consumeValidPendingSignupRewardEvent({
      eventId: getCookie(c, SIGNUP_REWARD_EVENT_COOKIE),
      ip: getClientIp(c.req.raw.headers),
      email,
    });
    if (!isValid) return errors.badRequest(c, "Signup verification required");
  }

  await next();
});

// Mount Better Auth routes (doesn't need RPC type inference)
// Using wildcard pattern per Better Auth docs: https://www.better-auth.com/docs/integrations/hono
baseApp.use("/api/auth/admin/*", createAuthAdminGuard());
baseApp.on(["POST", "GET"], "/api/auth/*", (c) => {
  return auth.handler(c.req.raw);
});

// Inject services into context for dependency injection
baseApp.use("*", servicesMiddleware());

const appGenerationClearanceRoutes = [
  "/api/ai-images/decompose",
  "/api/ai-images/edit-video",
  "/api/ai-images/expand",
  "/api/ai-images/generate",
  "/api/ai-images/inpaint",
  "/api/ai-images/remove-background",
  "/api/ai-images/upscale",
  "/api/ai-images/video",
  "/api/generation-tasks/retry",
  "/api/generation-tasks/submit",
] as const;

for (const path of appGenerationClearanceRoutes) {
  baseApp.use(path, bodyLimit({ maxSize: 256 * 1024 }));
  baseApp.use(path, requireGenerationClearance("app-canary"));
}

const marketingGenerationClearanceRoutes = [
  "/api/marketing-tools/generate",
  "/api/marketing-tools/layerize",
  "/api/marketing-tools/remove-background",
  "/api/marketing-tools/upscale",
] as const;

for (const path of marketingGenerationClearanceRoutes) {
  baseApp.use(path, bodyLimit({ maxSize: 256 * 1024 }));
  baseApp.use(path, requireGenerationClearance("marketing"));
}

/**
 * Main Hono application with chained routes for RPC type inference
 * IMPORTANT: Use chained .route() calls to preserve type information
 */
// Track server shutdown state for health checks
let isShuttingDown = false;

// Canvas text context has a separate budget from generation commands.
baseApp.use("/api/agent/chat", bodyLimit({ maxSize: 5 * 1024 * 1024 }));

const app = baseApp
  .get("/", (c) => c.notFound())
  .get("/debug-sentry", () => {
    throw new Error("My first Sentry error!");
  })
  // Keep liveness independent from Postgres so frequent probes do not prevent Neon autosuspend.
  .get("/__health", (c) => {
    if (isShuttingDown) {
      return c.json({ status: "shutting_down" }, 503);
    }
    return c.json({ status: "ok" });
  })
  // Use this separately for low-frequency database readiness monitoring.
  .get("/__ready", async (c) => {
    if (isShuttingDown) {
      return c.json({ status: "shutting_down" }, 503);
    }
    const dbHealth = await checkDatabaseHealth();
    return c.json({ status: dbHealth.healthy ? "ok" : "degraded" }, dbHealth.healthy ? 200 : 503);
  })
  .route("/api/projects", projectsRoute)
  .route("/api/ai-images", aiImagesRoute)
  .route("/api/ai-videos", aiVideosRoute)
  .route("/api/marketing-tools", marketingToolsRoute)
  .route("/api/brand-briefs", brandBriefsRoute)
  .route("/api/turnstile/generation", generationClearanceRoute)
  .route("/api/generation-tasks", generationTasksRoute)
  .route("/api/checkout", checkoutRoute)
  .route("/api/dev", devRoute)
  .route("/api/orders", ordersRoute)
  .route("/api/webhooks", webhooksRoute)
  .route("/api/user", userRoute)
  .route("/api/feedback", feedbackRoute)
  .route("/api/profiles", profilesRoute)
  .route("/api/explore", exploreRoute)
  .route("/api/referral", referralRoute)
  .route("/api/signup-rewards", signupRewardsRoute)
  .route("/api/admin/showcase", adminShowcaseRoute)
  .route("/api/admin", adminRoute)
  .route("/api/assets", assetsRoute)
  .route("/api/moodboards", moodboardsRoute)
  .route("/api/agent", agentRoute);

/**
 * Export the app type for frontend type inference
 * This is the key to end-to-end type safety
 */
export type AppType = typeof app;

// Start server
let server: ServerType | null = null;

async function startServer() {
  await initializeAuthAdminUserIds();

  const publicUrl = process.env.PORTLESS_URL || `http://localhost:${env.PORT}`;
  appLogger.info(
    {
      publicUrl,
      localLogFile: process.env.NODE_ENV === "production" ? undefined : getApiLogFilePath(),
    },
    "server running",
  );
  server = serve({
    fetch: app.fetch,
    port: env.PORT,
  });
}

let uploadCleanup: Promise<unknown> | undefined;
let uploadCleanupTimer: ReturnType<typeof setInterval> | undefined;
if (process.env.NODE_ENV !== "test") {
  uploadCleanupTimer = setInterval(
    () => {
      if (uploadCleanup || !getDefaultR2Service().isConfigured()) return;
      uploadCleanup = cleanupAbandonedMediaUploads(getDefaultR2Service())
        .catch((error) => appLogger.error({ error }, "abandoned upload cleanup failed"))
        .finally(() => {
          uploadCleanup = undefined;
        });
    },
    60 * 60 * 1000,
  );
  uploadCleanupTimer.unref();
  void startServer().catch((error) => {
    appLogger.fatal({ error }, "server startup failed");
    process.exit(1);
  });
}

/**
 * Graceful shutdown handler
 * Ensures in-flight requests complete and resources are cleaned up
 */
async function gracefulShutdown(signal: string) {
  appLogger.info({ signal }, "graceful shutdown started");
  isShuttingDown = true;
  clearInterval(uploadCleanupTimer);
  await uploadCleanup;

  // Give load balancer time to stop sending traffic (health check returns 503)
  const drainDelay = 5000;
  appLogger.info({ drainDelay }, "waiting for traffic to drain");
  await new Promise((resolve) => setTimeout(resolve, drainDelay));

  // Close HTTP server (stop accepting new connections)
  if (server) {
    appLogger.info("closing http server");
    await new Promise<void>((resolve, reject) => {
      server!.close((err) => {
        if (err) {
          appLogger.error({ err }, "error closing http server");
          reject(err);
        } else {
          appLogger.info("http server closed");
          resolve();
        }
      });
    });
  }

  // Close database connections
  appLogger.info("closing database connections");
  await closeDatabase();
  appLogger.info("database connections closed");

  if (isSentryConfigured()) {
    await Sentry.flush(2000);
  }

  appLogger.info("graceful shutdown complete");
  process.exit(0);
}

// Register shutdown handlers
process.on("SIGTERM", () => gracefulShutdown("SIGTERM"));
process.on("SIGINT", () => gracefulShutdown("SIGINT"));

// Handle uncaught exceptions and unhandled rejections
process.on("uncaughtException", (err) => {
  appLogger.fatal({ err }, "uncaught exception");
  gracefulShutdown("uncaughtException");
});

process.on("unhandledRejection", (reason, promise) => {
  appLogger.error({ reason, promise }, "unhandled rejection");
  // Don't exit on unhandled rejection, just log it
  // This prevents the server from crashing on recoverable errors
});

export default app;
