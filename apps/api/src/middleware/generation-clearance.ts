import { ERROR_CODES } from "@repo/shared";
import type { MiddlewareHandler } from "hono";
import { requiresGenerationClearance } from "../lib/generation-clearance-policy";
import { getGenerationClearanceExpiry } from "../lib/generation-clearance-service";
import { getSessionOrMock } from "../lib/mock-session";
import { requestContext } from "../lib/request-context";
import { err } from "../lib/response";

type GenerationClearanceScope = "app" | "marketing";

export function requireGenerationClearance(scope: GenerationClearanceScope): MiddlewareHandler {
  return async (c, next) => {
    if (c.req.method !== "POST") return next();

    const session = await getSessionOrMock(c);
    const context = requestContext.getStore();
    if (!session) return next();
    if (!(await requiresGenerationClearance(session.user.id, session.session.id, scope)).required) {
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
