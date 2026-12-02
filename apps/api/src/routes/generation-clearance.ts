import type { GenerationClearanceStatus } from "@repo/shared";
import { Hono } from "hono";
import { requiresGenerationClearance } from "../lib/generation-clearance-policy";
import {
  getGenerationClearanceExpiry,
  grantGenerationClearance,
} from "../lib/generation-clearance-service";
import { getSessionOrMock } from "../lib/mock-session";
import { requestContext } from "../lib/request-context";
import { errors, ok } from "../lib/response";
import { requireTurnstile } from "../middleware/turnstile";

const generationClearanceRoute = new Hono()
  .get("/", async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) return errors.unauthorized(c);

    c.header("Cache-Control", "private, no-store");
    const decision = await requiresGenerationClearance(session.user.id, session.session.id, "app");
    const expiresAt = decision.required
      ? await getGenerationClearanceExpiry({
          userId: session.user.id,
          sessionId: session.session.id,
        })
      : null;
    return ok(c, {
      exempt: !decision.required,
      reason: decision.reason,
      active: Boolean(expiresAt),
      expiresAt: expiresAt?.toISOString() ?? null,
    } satisfies GenerationClearanceStatus);
  })
  .post(
    "/",
    async (c, next) => {
      await getSessionOrMock(c);
      await next();
    },
    requireTurnstile("generation", true),
    async (c) => {
      const session = await getSessionOrMock(c);
      if (!session) return errors.unauthorized(c);

      const expiresAt = await grantGenerationClearance({
        userId: session.user.id,
        sessionId: session.session.id,
      });
      const context = requestContext.getStore();
      if (context) context.clearanceExpiresAt = expiresAt.toISOString();
      return ok(c, { active: true, expiresAt: expiresAt.toISOString() });
    },
  );

export default generationClearanceRoute;
