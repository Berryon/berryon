import { zValidator } from "@hono/zod-validator";
import { publishExploreWorkSchema } from "@repo/shared";
import { Hono } from "hono";
import { publishExploreWork } from "../../lib/explore-service";
import { getSessionOrMock } from "../../lib/mock-session";
import { errors, ok } from "../../lib/response";
import { handleExploreServiceError } from "./errors";

const publishRoute = new Hono().post(
  "/",
  zValidator("json", publishExploreWorkSchema),
  async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) {
      return errors.unauthorized(c);
    }

    try {
      const work = await publishExploreWork(session.user.id, c.req.valid("json"), c.var.r2Service);
      return ok(c, { work }, 201);
    } catch (error) {
      return handleExploreServiceError(c, error);
    }
  },
);

export default publishRoute;
