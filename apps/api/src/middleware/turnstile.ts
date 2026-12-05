import type { MiddlewareHandler } from "hono";
import { getClientIp } from "../lib/rate-limit";
import { requestContext } from "../lib/request-context";
import { errors } from "../lib/response";
import { verifyTurnstileToken } from "../lib/turnstile-service";

export function requireTurnstile(expectedAction: string, forceEnabled?: true): MiddlewareHandler {
  return async (c, next) => {
    if (c.req.method !== "POST") return next();

    const result = await verifyTurnstileToken({
      token: c.req.header("cf-turnstile-response") ?? "",
      remoteIp: getClientIp(c.req.raw.headers),
      expectedAction,
      forceEnabled,
    });
    const context = requestContext.getStore();
    if (context) {
      context.verification = "turnstile_disabled";
      if (result.enabled)
        context.verification = result.success ? "turnstile_passed" : "turnstile_failed";
    }
    if (result.errorCodes?.includes("internal-error")) {
      return errors.serviceUnavailable(c, "Turnstile verification temporarily unavailable");
    }
    if (!result.success) return errors.badRequest(c, "Turnstile verification failed");

    await next();
  };
}
