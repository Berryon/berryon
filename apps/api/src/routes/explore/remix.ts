import { zValidator } from "@hono/zod-validator";
import { remixExploreAssetSchema } from "@repo/shared";
import { Hono } from "hono";
import { ExploreServiceError, getRemixPayload } from "../../lib/explore-service";
import { getSessionOrMock } from "../../lib/mock-session";
import { errors, ok } from "../../lib/response";

function toRouteError(c: Parameters<typeof errors.badRequest>[0], error: ExploreServiceError) {
  if (error.code === "FORBIDDEN") {
    return errors.forbidden(c, error.message);
  }

  if (error.code === "NOT_FOUND") {
    return errors.notFound(c, error.message);
  }

  return errors.badRequest(c, error.message);
}

const remixRoute = new Hono().post("/", zValidator("json", remixExploreAssetSchema), async (c) => {
  const session = await getSessionOrMock(c);
  if (!session) {
    return errors.unauthorized(c);
  }

  try {
    const result = await getRemixPayload(session.user.id, c.req.valid("json"));
    return ok(c, result);
  } catch (error) {
    if (error instanceof ExploreServiceError) {
      return toRouteError(c, error);
    }
    throw error;
  }
});

export default remixRoute;
