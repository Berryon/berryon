import { zValidator } from "@hono/zod-validator";
import { publishExploreWorkSchema } from "@repo/shared";
import { Hono } from "hono";
import { ExploreServiceError, publishExploreWork } from "../../lib/explore-service";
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

const publishRoute = new Hono().post(
  "/",
  zValidator("json", publishExploreWorkSchema),
  async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) {
      return errors.unauthorized(c);
    }

    try {
      const work = await publishExploreWork(session.user.id, c.req.valid("json"));
      return ok(c, { work }, 201);
    } catch (error) {
      if (error instanceof ExploreServiceError) {
        return toRouteError(c, error);
      }
      throw error;
    }
  },
);

export default publishRoute;
