import { serve } from "@hono/node-server";
import type { ServerType } from "@hono/node-server";
import { sentry } from "@sentry/hono/node";
import { Hono } from "hono";
import { cors } from "hono/cors";
import { logger } from "hono/logger";
import { auth } from "./auth";
import { checkDatabaseHealth, closeDatabase } from "./db";
import { env } from "./env";
import { AUTH_IP_LIMIT, GLOBAL_IP_LIMIT } from "./lib/rate-limit";
import { ipRateLimit } from "./middleware/rate-limit";
import { servicesMiddleware } from "./middleware/services";
import adminRoute from "./routes/admin";
import adminShowcaseRoute from "./routes/admin-showcase";
import agentRoute from "./routes/agent/index";
import aiImagesRoute from "./routes/ai-images/index";
import aiVideosRoute from "./routes/ai-videos/index";
import { assetsRoute } from "./routes/assets";
import brandBriefsRoute from "./routes/brand-briefs";
import checkoutRoute from "./routes/checkout";
import exploreRoute from "./routes/explore";
import feedbackRoute from "./routes/feedback";
import generationTasksRoute from "./routes/generation-tasks";
import marketingToolsRoute from "./routes/marketing-tools";
import moodboardsRoute from "./routes/moodboards";
import ordersRoute from "./routes/orders";
import postsRoute from "./routes/posts";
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
      console.log(`[Proxy] HTTP proxy configured: ${proxyUrl}`);
    })
    .catch(() => {
      console.warn("[Proxy] Failed to configure proxy: undici not available");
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
  console.error("[Error] Unhandled error:", err.message, err.stack);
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

baseApp.use("*", logger());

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

// Strict per-IP rate limit on all auth endpoints.
// Must be applied before auth.handler, otherwise Better Auth processes the
// request (and may hit the DB) before we get a chance to reject it.
baseApp.use("/api/auth/*", ipRateLimit("auth", AUTH_IP_LIMIT));

// Mount Better Auth routes (doesn't need RPC type inference)
// Using wildcard pattern per Better Auth docs: https://www.better-auth.com/docs/integrations/hono
baseApp.on(["POST", "GET"], "/api/auth/*", (c) => {
  return auth.handler(c.req.raw);
});

// Inject services into context for dependency injection
baseApp.use("*", servicesMiddleware());

/**
 * Main Hono application with chained routes for RPC type inference
 * IMPORTANT: Use chained .route() calls to preserve type information
 */
// Track server shutdown state for health checks
let isShuttingDown = false;

const app = baseApp
  .get("/", (c) => c.notFound())
  .get("/debug-sentry", () => {
    throw new Error("My first Sentry error!");
  })
  // Unguessable health path. Zeabur probes TCP, not HTTP, so this is reserved
  // for external monitoring (UptimeRobot / Better Stack) we may add later.
  .get("/__health", async (c) => {
    if (isShuttingDown) {
      return c.json({ status: "shutting_down" }, 503);
    }
    const dbHealth = await checkDatabaseHealth();
    return c.json({ status: dbHealth.healthy ? "ok" : "degraded" }, dbHealth.healthy ? 200 : 503);
  })
  .route("/api/posts", postsRoute)
  .route("/api/projects", projectsRoute)
  .route("/api/ai-images", aiImagesRoute)
  .route("/api/ai-videos", aiVideosRoute)
  .route("/api/marketing-tools", marketingToolsRoute)
  .route("/api/brand-briefs", brandBriefsRoute)
  .route("/api/generation-tasks", generationTasksRoute)
  .route("/api/checkout", checkoutRoute)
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

if (process.env.NODE_ENV !== "test") {
  const publicUrl = process.env.PORTLESS_URL || `http://localhost:${env.PORT}`;
  console.log(`🚀 Server running on ${publicUrl}`);
  server = serve({
    fetch: app.fetch,
    port: env.PORT,
  });
}

/**
 * Graceful shutdown handler
 * Ensures in-flight requests complete and resources are cleaned up
 */
async function gracefulShutdown(signal: string) {
  console.log(`\n[Shutdown] ${signal} received, starting graceful shutdown...`);
  isShuttingDown = true;

  // Give load balancer time to stop sending traffic (health check returns 503)
  const drainDelay = 5000;
  console.log(`[Shutdown] Waiting ${drainDelay}ms for traffic to drain...`);
  await new Promise((resolve) => setTimeout(resolve, drainDelay));

  // Close HTTP server (stop accepting new connections)
  if (server) {
    console.log("[Shutdown] Closing HTTP server...");
    await new Promise<void>((resolve, reject) => {
      server!.close((err) => {
        if (err) {
          console.error("[Shutdown] Error closing server:", err);
          reject(err);
        } else {
          console.log("[Shutdown] HTTP server closed");
          resolve();
        }
      });
    });
  }

  // Close database connections
  console.log("[Shutdown] Closing database connections...");
  await closeDatabase();
  console.log("[Shutdown] Database connections closed");

  if (isSentryConfigured()) {
    await Sentry.flush(2000);
  }

  console.log("[Shutdown] Graceful shutdown complete");
  process.exit(0);
}

// Register shutdown handlers
process.on("SIGTERM", () => gracefulShutdown("SIGTERM"));
process.on("SIGINT", () => gracefulShutdown("SIGINT"));

// Handle uncaught exceptions and unhandled rejections
process.on("uncaughtException", (err) => {
  console.error("[Fatal] Uncaught exception:", err);
  gracefulShutdown("uncaughtException");
});

process.on("unhandledRejection", (reason, promise) => {
  console.error("[Fatal] Unhandled rejection at:", promise, "reason:", reason);
  // Don't exit on unhandled rejection, just log it
  // This prevents the server from crashing on recoverable errors
});

export default app;
