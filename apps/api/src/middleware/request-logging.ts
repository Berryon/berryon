import { randomUUID } from "node:crypto";
import type { MiddlewareHandler } from "hono";
import { appLogger } from "../lib/logger";

const httpLogger = appLogger.child({ component: "http" });
const quietSuccessPaths = new Set(["/__health", "/api/generation-tasks/status"]);

function isRoutineSuccessfulRequest(method: string, path: string): boolean {
  return method === "OPTIONS" || quietSuccessPaths.has(path);
}

export const requestLogging = (): MiddlewareHandler => {
  return async (c, next) => {
    const requestId = c.req.header("x-request-id") ?? randomUUID();
    const startedAt = performance.now();

    c.set("requestId", requestId);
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
      } else if (isRoutineSuccessfulRequest(logData.method, logData.path)) {
        httpLogger.debug(logData, "http request completed");
      } else {
        httpLogger.info(logData, "http request completed");
      }
    }
  };
};

declare module "hono" {
  interface ContextVariableMap {
    requestId: string;
  }
}
