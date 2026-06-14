import { randomUUID } from "node:crypto";
import type { MiddlewareHandler } from "hono";
import { appLogger } from "../lib/logger";

const httpLogger = appLogger.child({ component: "http" });

export const requestLogging = (): MiddlewareHandler => {
  return async (c, next) => {
    const requestId = c.req.header("x-request-id") ?? randomUUID();
    const startedAt = performance.now();

    c.header("x-request-id", requestId);

    try {
      await next();
    } finally {
      const durationMs = Math.round(performance.now() - startedAt);
      const logData = {
        requestId,
        method: c.req.method,
        path: new URL(c.req.url).pathname,
        status: c.res.status,
        durationMs,
        userAgent: c.req.header("user-agent"),
      };

      if (c.res.status >= 500) {
        httpLogger.error(logData, "http request completed");
      } else if (c.res.status >= 400) {
        httpLogger.warn(logData, "http request completed");
      } else {
        httpLogger.info(logData, "http request completed");
      }
    }
  };
};
