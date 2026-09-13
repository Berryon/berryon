import { Hono } from "hono";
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

    const expiresAt = await getGenerationClearanceExpiry({
      userId: session.user.id,
      sessionId: session.session.id,
    });
    return ok(c, {
      active: Boolean(expiresAt),
      expiresAt: expiresAt?.toISOString() ?? null,
    });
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
