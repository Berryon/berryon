import { ERROR_CODES } from "@repo/shared";
import type { MiddlewareHandler } from "hono";
import { env } from "../env";
import { getGenerationClearanceExpiry } from "../lib/generation-clearance-service";
import { getSessionOrMock, type SessionData } from "../lib/mock-session";
import { requestContext } from "../lib/request-context";
import { err } from "../lib/response";

type GenerationClearanceScope = "app" | "marketing";

export function needsGenerationClearance(
  session: SessionData,
  scope: GenerationClearanceScope,
): boolean {
  // Match token verification's local no-key mode without weakening production checks.
  if (env.NODE_ENV === "development" && !env.TURNSTILE_SECRET_KEY) return false;
  if (session.session.id.startsWith("automation-session-")) return false;
  if (scope === "marketing" && env.NODE_ENV !== "production")
    return Boolean(env.TURNSTILE_SECRET_KEY);
  return true;
}

export function requireGenerationClearance(scope: GenerationClearanceScope): MiddlewareHandler {
  return async (c, next) => {
    if (c.req.method !== "POST") return next();

    const session = await getSessionOrMock(c);
    const context = requestContext.getStore();
    if (!session) return next();
    if (!needsGenerationClearance(session, scope)) {
      if (context) context.verification = "exempt";
      return next();
    }

    const expiresAt = await getGenerationClearanceExpiry({
      userId: session.user.id,
      sessionId: session.session.id,
    });
    if (context) {
      context.verification = expiresAt ? "clearance_valid" : "clearance_missing";
      context.clearanceExpiresAt = expiresAt?.toISOString();
    }
    if (!expiresAt) {
      return err(
        c,
        403,
        "Generation verification required",
        ERROR_CODES.GENERATION_CLEARANCE_REQUIRED,
      );
    }

    await next();
  };
}
