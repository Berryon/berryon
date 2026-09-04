import { ERROR_CODES } from "@repo/shared";
import type { MiddlewareHandler } from "hono";
import { isAdminEmail } from "../auth-admin-ids";
import { env } from "../env";
import { getGenerationClearanceExpiry } from "../lib/generation-clearance-service";
import { type SessionData, getSessionOrMock } from "../lib/mock-session";
import { err } from "../lib/response";

type GenerationClearanceScope = "app-canary" | "marketing";

export function needsGenerationClearance(
  session: SessionData,
  scope: GenerationClearanceScope,
): boolean {
  if (session.session.id.startsWith("automation-session-")) return false;
  if (scope === "marketing") return Boolean(env.TURNSTILE_SECRET_KEY);
  return isAdminEmail(session.user.email);
}

export function requireGenerationClearance(scope: GenerationClearanceScope): MiddlewareHandler {
  return async (c, next) => {
    if (c.req.method !== "POST") return next();

    const session = await getSessionOrMock(c);
    if (!session || !needsGenerationClearance(session, scope)) return next();

    const expiresAt = await getGenerationClearanceExpiry({
      userId: session.user.id,
      sessionId: session.session.id,
    });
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
