import { randomUUID } from "node:crypto";
import { isIP } from "node:net";
import type { MiddlewareHandler } from "hono";
import { appLogger } from "../lib/logger";
import { extractNetworkSignals } from "../lib/network-risk";
import { getClientIp } from "../lib/rate-limit";
import { requestContext } from "../lib/request-context";
import { recordSecurityEvent } from "../lib/security-audit";

const httpLogger = appLogger.child({ component: "http" });
const quietSuccessPaths = new Set([
  "/__health",
  "/api/generation-tasks/status",
  "/api/project-review/sync",
]);
const generationPaths = new Set(
  [
    "generate",
    "inpaint",
    "upscale",
    "angle",
    "expand",
    "decompose",
    "remove-background",
    "video",
    "edit-video",
  ].map((action) => `/api/ai-images/${action}`),
);

export const requestLogging = (): MiddlewareHandler => {
  return async (c, next) => {
    const requestId = randomUUID();
    const startedAt = performance.now();
    const path = new URL(c.req.url).pathname.replace(/\/$/, "");
    const reportedIp = getClientIp(c.req.raw.headers);
    const network = extractNetworkSignals(c.req.raw.headers);
    c.set("requestId", requestId);
    c.header("x-request-id", requestId);

    return requestContext.run(
      {
        requestId,
        path,
        ip: isIP(reportedIp) ? reportedIp : null,
        // Explicit deployment assertion, not something the client can claim in a header.
        ipTrusted: process.env.AUDIT_TRUST_PROXY_HEADERS === "true" && isIP(reportedIp) !== 0,
        country: network.country,
        asn: network.asn,
        hostingOrVpnAsn: network.hostingOrVpnAsn,
        userAgent: c.req.header("user-agent")?.slice(0, 512) ?? null,
      },
      async () => {
        try {
          await next();
        } finally {
          const context = requestContext.getStore();
          const logData = {
            requestId,
            method: c.req.method,
            path,
            status: c.res.status,
            durationMs: Math.round(performance.now() - startedAt),
            userId: context?.userId,
            sessionHash: context?.sessionHash,
          };
          if (c.res.status >= 500) httpLogger.error(logData, "http request completed");
          else if (c.res.status >= 400) httpLogger.warn(logData, "http request completed");
          else if (c.req.method === "OPTIONS" || quietSuccessPaths.has(path))
            httpLogger.debug(logData, "http request completed");
          else httpLogger.info(logData, "http request completed");

          const generation =
            generationPaths.has(path) ||
            path === "/api/generation-tasks/retry" ||
            path === "/api/admin/showcase/submit" ||
            path.startsWith("/api/marketing-tools/") ||
            path === "/api/agent/chat";
          const verification = path === "/api/turnstile/generation";
          if (
            c.req.method === "POST" &&
            (verification || (generation && c.res.status >= 400 && !context?.generationEvents))
          ) {
            let outcome = "allowed";
            if (c.res.status >= 500) outcome = "error";
            else if (c.res.status >= 400) outcome = "rejected";
            let event = verification ? "generation_verification" : "generation_rejected";
            if (!verification && outcome === "error") event = "generation_failed";
            await recordSecurityEvent({
              event,
              outcome,
              httpStatus: c.res.status,
              reason:
                context?.rejectionCode ?? (c.res.status >= 400 ? `HTTP_${c.res.status}` : null),
            });
          }
        }
      },
    );
  };
};

declare module "hono" {
  interface ContextVariableMap {
    requestId: string;
  }
}
