import type { ServerType } from "@hono/node-server";
import { serve } from "@hono/node-server";
import { sentry } from "@sentry/hono/node";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { compress } from "hono/compress";
import type { HonoBase } from "hono/hono-base";
import type { BlankEnv, MergeSchemaPath } from "hono/types";
import { auth } from "./auth";
import { initializeAuthAdminUserIds } from "./auth-admin-ids";
import { checkDatabaseHealth, closeDatabase } from "./db";
import { warnIfDevDatabaseNotReady } from "./db/dev-preflight";
import { env } from "./env";
import { sweepAgentRunCharges } from "./lib/agent-run-billing";
import { ensureCloudSecurityReady } from "./lib/cloud-security-loader";
import { DesktopCloudError } from "./lib/desktop-cloud-client";
import { createDesktopSecurityMiddleware, isDesktopMode } from "./lib/desktop-security";
import { deviceIdentityMiddleware } from "./lib/device-identity";
import { startFlowSweep } from "./lib/flow-runs";
import {
  analyticsIdentityMiddleware,
  startGenerationAnalyticsSweep,
} from "./lib/generation-analytics";
import { appLogger, getApiLogFilePath } from "./lib/logger";
import { cleanupAbandonedMediaUploads } from "./lib/media-upload-cleanup";
import { getSessionOrMock, isMockSessionEnabled } from "./lib/mock-session";
import { PricingUnavailableError } from "./lib/pricing-tariffs-loader";
import { AUTH_IP_LIMIT, GLOBAL_IP_LIMIT } from "./lib/rate-limit";
import { closeRealtimeBus } from "./lib/realtime-bus";
import { err, ok } from "./lib/response";
import { ensureSelfHostS3Bucket } from "./lib/s3-init";
import { cleanupSecurityEvents } from "./lib/security-audit";
import { getStripe } from "./lib/stripe";
import { startStripeWebhookHealthMonitor } from "./lib/stripe-webhook-health";
import { UploadRelayError } from "./lib/upload-relay";
import { createAuthAdminGuard } from "./middleware/auth-admin";
import { createCorsMiddleware } from "./middleware/cors";
import { requireGenerationClearance } from "./middleware/generation-clearance";
import { rejectBlockedIp } from "./middleware/ip-block";
import { ipRateLimit } from "./middleware/rate-limit";
import { requestIntegrityMiddleware } from "./middleware/request-integrity";
import { requestLogging } from "./middleware/request-logging";
import { getDefaultR2Service, servicesMiddleware } from "./middleware/services";
import adminRoute from "./routes/admin";
import adminShowcaseRoute from "./routes/admin-showcase";
import { startDeliverableSweep } from "./routes/agent/deliverables/continuation";
import agentRoute from "./routes/agent/index";
import { closeMastraQuestionStorage } from "./routes/agent/mastra-question-storage";
import { recoverAgentQuestions } from "./routes/agent/question-continuation";
import { scanAgentHealth } from "./routes/agent-health-scan";
import aiImagesRoute from "./routes/ai-images/index";
import aiVideosRoute from "./routes/ai-videos/index";
import { assetsRoute } from "./routes/assets";
import brandBriefsRoute from "./routes/brand-briefs";
import byokRoute from "./routes/byok";
import checkoutRoute from "./routes/checkout";
import devRoute from "./routes/dev";
import exploreRoute from "./routes/explore";
import feedbackRoute from "./routes/feedback";
import flowRunsRoute from "./routes/flow-runs";
import flowShowcasesRoute from "./routes/flow-showcases";
import flowTemplatesRoute from "./routes/flow-templates";
import generationClearanceRoute from "./routes/generation-clearance";
import generationTasksRoute from "./routes/generation-tasks";
import { internalMediaRoute } from "./routes/internal-media";
import { createLocalMediaRoute, createLocalUploadRoute } from "./routes/local-storage";
import marketingToolsRoute from "./routes/marketing-tools";
import moodboardsRoute from "./routes/moodboards";
import ordersRoute from "./routes/orders";
import pricingTariffsRoute from "./routes/pricing-tariffs";
import profilesRoute from "./routes/profiles";
import { projectFoldersRoute } from "./routes/project-folders";
import projectReviewRoute from "./routes/project-review";
import projectsRoute from "./routes/projects";
import registrationAttributionRoute from "./routes/registration-attribution";
import signupRewardsRoute from "./routes/signup-rewards";
import { subjectsRoute } from "./routes/subjects";
import { teamsRoute } from "./routes/teams";
import ttsRoute from "./routes/tts";
import uploadTransfersRoute from "./routes/upload-transfers";
import userRoute from "./routes/user";
import webhooksRoute from "./routes/webhooks";
import { isSentryConfigured, Sentry } from "./sentry";

// Configure HTTP proxy for Node.js fetch (useful for local development).
// Runs here, not at file top, so the proxy env vars are read only after
// bootstrap.ts (in dev) or the hosting platform (in prod) has populated
// process.env.
const proxyUrl =
  process.env.HTTPS_PROXY ||
  process.env.https_proxy ||
  process.env.HTTP_PROXY ||
  process.env.http_proxy ||
  process.env.ALL_PROXY ||
  process.env.all_proxy;

if (proxyUrl) {
  import("undici")
    .then(({ EnvHttpProxyAgent, setGlobalDispatcher }) => {
      setGlobalDispatcher(new EnvHttpProxyAgent({ httpProxy: proxyUrl, httpsProxy: proxyUrl }));
      appLogger.info({ hasProxyUrl: true }, "http proxy configured");
    })
    .catch(() => {
      appLogger.warn("failed to configure http proxy: undici not available");
    });
} else if (process.env.NODE_ENV !== "test") {
  // Keep warm TLS connection pools alive to Cloudflare R2, APIMart, fal.ai, Stripe, and OAuth
  // instead of dropping idle sockets after Undici's 4-second default.
  import("undici")
    .then(({ Agent, setGlobalDispatcher }) => {
      setGlobalDispatcher(
        new Agent({
          keepAliveTimeout: 60_000,
          keepAliveMaxTimeout: 600_000,
          connections: 128,
        }),
      );
    })
    .catch(() => undefined);
}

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
  if (err instanceof DesktopCloudError)
    return c.json({ success: false, error: { message: err.message, code: err.code } }, err.status);
  if (err instanceof UploadRelayError) {
    return c.json(
      { success: false, error: { message: err.message, code: "UPLOAD_RELAY_UNAVAILABLE" } },
      503,
    );
  }
  if (err instanceof PricingUnavailableError) {
    return c.json(
      { success: false, error: { message: err.message, code: "PRICING_UNAVAILABLE" } },
      503,
    );
  }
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

baseApp.use("*", createDesktopSecurityMiddleware());

// Internal generation-runtime media processing endpoints. Mounted before global IP rate
// limiting and response compression so Cloudflare Worker egress is never throttled by shared IP
// and binary JPEG previews preserve exact Content-Length headers. Protected by constant-time
// GENERATION_RUNTIME_SERVICE_TOKEN bearer auth.
baseApp.route("/internal/media", internalMediaRoute);
baseApp.route("/api/local-storage", createLocalUploadRoute());
baseApp.route("/media", createLocalMediaRoute());

// Global IP rate limit — first line of defense against floods on any path.
// Unauthenticated and authenticated traffic both pass through this.
if (!isDesktopMode()) {
  baseApp.use("*", ipRateLimit("global", GLOBAL_IP_LIMIT));
}

baseApp.use("*", createCorsMiddleware(env));
baseApp.use("*", compress({ threshold: 1024 }));

baseApp.use("/api/*", rejectBlockedIp);
baseApp.use("/api/*", deviceIdentityMiddleware());
baseApp.use("/api/*", analyticsIdentityMiddleware());

// Strict per-IP rate limit on all auth endpoints.
// Must be applied before auth.handler, otherwise Better Auth processes the
// request (and may hit the DB) before we get a chance to reject it.
if (!isDesktopMode()) {
  baseApp.use("/api/auth/*", ipRateLimit("auth", AUTH_IP_LIMIT));
  baseApp.use("/api/signup-rewards/*", ipRateLimit("signup-rewards", AUTH_IP_LIMIT));
  baseApp.use(
    "/api/registration-attribution/*",
    ipRateLimit("registration-attribution", AUTH_IP_LIMIT),
  );
}
baseApp.use("/api/*", requestIntegrityMiddleware());

// Mount Better Auth routes (doesn't need RPC type inference)
// Using wildcard pattern per Better Auth docs: https://www.better-auth.com/docs/integrations/hono
baseApp.use("/api/auth/admin/*", createAuthAdminGuard());
baseApp.on(["POST", "GET"], "/api/auth/*", async (c) => {
  if (c.req.method === "GET" && c.req.path === "/api/auth/get-session" && isMockSessionEnabled()) {
    const res = await auth.handler(c.req.raw);
    const data = (await res
      .clone()
      .json()
      .catch(() => null)) as { session?: unknown } | null;
    if (data?.session) {
      return res;
    }
    return c.json(await getSessionOrMock(c));
  }
  return auth.handler(c.req.raw);
});

// Inject services into context for dependency injection
baseApp.use("*", servicesMiddleware());

const generationBodyLimit = bodyLimit({
  maxSize: 256 * 1024,
  onError: (c) => err(c, 413, "Generation request exceeds 256 KiB", "PAYLOAD_TOO_LARGE"),
});

const appGenerationClearanceRoutes = [
  "/api/flow-runs",
  "/api/ai-images/decompose",
  "/api/ai-images/edit-video",
  "/api/ai-images/edit-video/quote",
  "/api/ai-images/angle",
  "/api/ai-images/expand",
  "/api/ai-images/extract-text",
  "/api/ai-images/generate",
  "/api/ai-images/inpaint",
  "/api/ai-images/mockup-surface",
  "/api/ai-images/recognize-point",
  "/api/ai-images/remove-background",
  "/api/ai-images/upscale",
  "/api/ai-images/vectorize",
  "/api/ai-images/video",
  "/api/generation-tasks/retry",
] as const;

for (const path of appGenerationClearanceRoutes) {
  baseApp.use(path, generationBodyLimit);
  baseApp.use(path, requireGenerationClearance("app"));
}

const marketingGenerationClearanceRoutes = [
  "/api/marketing-tools/generate",
  "/api/marketing-tools/video",
  "/api/marketing-tools/video/private-avatar",
  "/api/marketing-tools/layerize",
  "/api/marketing-tools/remove-background",
  "/api/marketing-tools/upscale",
  "/api/marketing-tools/image-to-prompt",
] as const;

for (const path of marketingGenerationClearanceRoutes) {
  baseApp.use(path, generationBodyLimit);
  baseApp.use(path, requireGenerationClearance("marketing"));
}

/**
 * Main Hono application with chained routes for RPC type inference
 * IMPORTANT: Use chained .route() calls to preserve type information
 */
// Track server shutdown state for health checks
let isShuttingDown = false;

// Canvas text context has a separate budget from generation commands.
for (const path of ["/api/agent/chat", "/api/agent/flow/chat"]) {
  baseApp.use(path, bodyLimit({ maxSize: 5 * 1024 * 1024 }));
}

const systemApp = baseApp
  .get("/", (c) => c.notFound())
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
  .get("/api/login-providers", (c) => {
    c.header("Cache-Control", "no-store");
    return ok(c, { discord: Boolean(auth.options.socialProviders.discord) });
  });

const routedApp = systemApp
  .route("/api/projects", projectsRoute)
  .route("/api/flow-runs", flowRunsRoute)
  .route("/api/project-folders", projectFoldersRoute)
  .route("/api/project-review", projectReviewRoute)
  .route("/api/subjects", subjectsRoute)
  .route("/api/teams", teamsRoute)
  .route("/api/flow-templates", flowTemplatesRoute)
  .route("/api/flow-showcases", flowShowcasesRoute)
  .route("/api/ai-images", aiImagesRoute)
  .route("/api/upload-transfers", uploadTransfersRoute)
  .route("/api/ai-videos", aiVideosRoute)
  .route("/api/marketing-tools", marketingToolsRoute)
  .route("/api/brand-briefs", brandBriefsRoute)
  .route("/api/byok", byokRoute)
  .route("/api/turnstile/generation", generationClearanceRoute)
  .route("/api/generation-tasks", generationTasksRoute)
  .route("/api/checkout", checkoutRoute)
  .route("/api/dev", devRoute)
  .route("/api/orders", ordersRoute)
  .route("/api/pricing-tariffs", pricingTariffsRoute)
  .route("/api/webhooks", webhooksRoute)
  .route("/api/user", userRoute)
  .route("/api/feedback", feedbackRoute)
  .route("/api/profiles", profilesRoute)
  .route("/api/explore", exploreRoute)
  .route("/api/registration-attribution", registrationAttributionRoute)
  .route("/api/signup-rewards", signupRewardsRoute)
  .route("/api/admin/showcase", adminShowcaseRoute)
  .route("/api/admin", adminRoute)
  .route("/api/assets", assetsRoute)
  .route("/api/moodboards", moodboardsRoute)
  .route("/api/tts", ttsRoute)
  .route("/api/agent", agentRoute);

type RouteSchema<Route, Path extends string> =
  Route extends HonoBase<infer _Env, infer Schema, infer _Base>
    ? MergeSchemaPath<Schema, Path>
    : never;

type SystemSchema =
  typeof systemApp extends HonoBase<infer _Env, infer Schema, infer _Base> ? Schema : never;

type AppSchema =
  | SystemSchema
  | RouteSchema<typeof projectsRoute, "/api/projects">
  | RouteSchema<typeof flowRunsRoute, "/api/flow-runs">
  | RouteSchema<typeof projectFoldersRoute, "/api/project-folders">
  | RouteSchema<typeof projectReviewRoute, "/api/project-review">
  | RouteSchema<typeof subjectsRoute, "/api/subjects">
  | RouteSchema<typeof teamsRoute, "/api/teams">
  | RouteSchema<typeof flowTemplatesRoute, "/api/flow-templates">
  | RouteSchema<typeof flowShowcasesRoute, "/api/flow-showcases">
  | RouteSchema<typeof aiImagesRoute, "/api/ai-images">
  | RouteSchema<typeof uploadTransfersRoute, "/api/upload-transfers">
  | RouteSchema<typeof aiVideosRoute, "/api/ai-videos">
  | RouteSchema<typeof marketingToolsRoute, "/api/marketing-tools">
  | RouteSchema<typeof brandBriefsRoute, "/api/brand-briefs">
  | RouteSchema<typeof byokRoute, "/api/byok">
  | RouteSchema<typeof generationClearanceRoute, "/api/turnstile/generation">
  | RouteSchema<typeof generationTasksRoute, "/api/generation-tasks">
  | RouteSchema<typeof checkoutRoute, "/api/checkout">
  | RouteSchema<typeof devRoute, "/api/dev">
  | RouteSchema<typeof ordersRoute, "/api/orders">
  | RouteSchema<typeof pricingTariffsRoute, "/api/pricing-tariffs">
  | RouteSchema<typeof webhooksRoute, "/api/webhooks">
  | RouteSchema<typeof userRoute, "/api/user">
  | RouteSchema<typeof feedbackRoute, "/api/feedback">
  | RouteSchema<typeof profilesRoute, "/api/profiles">
  | RouteSchema<typeof exploreRoute, "/api/explore">
  | RouteSchema<typeof registrationAttributionRoute, "/api/registration-attribution">
  | RouteSchema<typeof signupRewardsRoute, "/api/signup-rewards">
  | RouteSchema<typeof adminShowcaseRoute, "/api/admin/showcase">
  | RouteSchema<typeof adminRoute, "/api/admin">
  | RouteSchema<typeof assetsRoute, "/api/assets">
  | RouteSchema<typeof moodboardsRoute, "/api/moodboards">
  | RouteSchema<typeof ttsRoute, "/api/tts">
  | RouteSchema<typeof agentRoute, "/api/agent">;

type PathsOf<Schema> = Schema extends unknown ? keyof Schema : never;
type SamePaths<Left, Right> = [Left] extends [Right]
  ? [Right] extends [Left]
    ? true
    : never
  : never;

const pathsMatchRoutes: SamePaths<
  PathsOf<
    typeof routedApp extends HonoBase<infer _Env, infer Schema, infer _Base> ? Schema : never
  >,
  PathsOf<AppSchema>
> = true;
void pathsMatchRoutes;

const app: Hono<BlankEnv, AppSchema, "/"> = routedApp;

/**
 * Frontend types come from here. Routes are named one by one above because an
 * inferred type outgrows the compiler limit as models are added.
 */
export type AppType = typeof app;

let server: ServerType | null = null;

async function startServer() {
  await ensureCloudSecurityReady({ required: env.BERRYON_REQUIRE_CLOUD_SECURITY });
  await initializeAuthAdminUserIds();
  if (env.SELF_HOST_MODE || (env.NODE_ENV === "development" && env.S3_ENDPOINT)) {
    await ensureSelfHostS3Bucket();
  }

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
  if (env.NODE_ENV === "development") {
    void warnIfDevDatabaseNotReady().catch(() => undefined);
  }
}

let securityCleanup: Promise<void> | undefined;
let securityCleanupTimer: ReturnType<typeof setInterval> | undefined;
let uploadCleanup: Promise<unknown> | undefined;
let uploadCleanupTimer: ReturnType<typeof setInterval> | undefined;
// The sweep reads deliverable tables, so it runs only where the release switch enables the feature.
const autoStartEnabled =
  process.env.NODE_ENV !== "test" && process.env.BERRYON_DISABLE_AUTOSTART !== "true";
const stopFlowSweep = autoStartEnabled ? startFlowSweep() : undefined;
const stopGenerationAnalytics = autoStartEnabled ? startGenerationAnalyticsSweep() : undefined;
const deliverableTimer =
  autoStartEnabled && process.env.AGENT_DELIVERABLE_SKILLS_ENABLED === "true"
    ? startDeliverableSweep()
    : undefined;
let questionRecovery: Promise<void> | undefined;
let questionRecoveryTimer: ReturnType<typeof setInterval> | undefined;
let healthSweep: Promise<void> | undefined;
let healthTimer: ReturnType<typeof setInterval> | undefined;
let agentBillingSweep: Promise<void> | undefined;
let agentBillingTimer: ReturnType<typeof setInterval> | undefined;
if (autoStartEnabled) {
  healthTimer = setInterval(
    () => {
      if (healthSweep) return;
      healthSweep = scanAgentHealth()
        .catch(() =>
          appLogger.error({ event: "agent_health_scan_failed" }, "Agent health scan failed"),
        )
        .finally(() => {
          healthSweep = undefined;
        });
    },
    5 * 60 * 1000,
  );
  healthTimer.unref();
  questionRecoveryTimer = setInterval(() => {
    if (!questionRecovery) {
      questionRecovery = recoverAgentQuestions()
        .catch((err) => appLogger.error({ err }, "Agent question recovery failed"))
        .finally(() => {
          questionRecovery = undefined;
        });
    }
  }, 30_000);
  questionRecoveryTimer.unref();
  agentBillingTimer = setInterval(() => {
    if (agentBillingSweep) return;
    agentBillingSweep = sweepAgentRunCharges()
      .then(() => undefined)
      .catch((err) => appLogger.error({ err }, "Agent run billing sweep failed"))
      .finally(() => {
        agentBillingSweep = undefined;
      });
  }, 60_000);
  agentBillingTimer.unref();
  securityCleanupTimer = setInterval(
    () => {
      if (securityCleanup) return;
      securityCleanup = cleanupSecurityEvents()
        .catch(() =>
          appLogger.error(
            { event: "security_cleanup_failed" },
            "security retention cleanup failed",
          ),
        )
        .finally(() => {
          securityCleanup = undefined;
        });
    },
    5 * 60 * 1000,
  );
  securityCleanupTimer.unref();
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
  if (process.env.NODE_ENV === "production" && process.env.STRIPE_SECRET_KEY) {
    startStripeWebhookHealthMonitor(getStripe);
  }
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
  await stopFlowSweep?.();
  await stopGenerationAnalytics?.();
  clearInterval(healthTimer);
  await healthSweep;
  clearInterval(questionRecoveryTimer);
  clearInterval(deliverableTimer);
  await questionRecovery;
  clearInterval(agentBillingTimer);
  await agentBillingSweep;
  clearInterval(securityCleanupTimer);
  await securityCleanup;
  clearInterval(uploadCleanupTimer);
  await uploadCleanup;

  // Give load balancer time to stop sending traffic (health check returns 503)
  const drainDelay = isDesktopMode() ? 0 : 5000;
  if (drainDelay > 0) {
    appLogger.info({ drainDelay }, "waiting for traffic to drain");
    await new Promise((resolve) => setTimeout(resolve, drainDelay));
  }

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

  // Close database and realtime connections
  appLogger.info("closing database connections");
  await Promise.all([closeRealtimeBus(), closeDatabase(), closeMastraQuestionStorage()]);
  appLogger.info("database connections closed");

  if (isSentryConfigured()) {
    await Sentry.flush(2000);
  }

  appLogger.info("graceful shutdown complete");
  process.exit(0);
}

if (autoStartEnabled) {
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
}

export default app;
