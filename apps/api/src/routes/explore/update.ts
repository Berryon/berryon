import { zValidator } from "@hono/zod-validator";
import { updateExploreWorkSchema } from "@repo/shared";
import { Hono } from "hono";
import { updateExploreWork } from "../../lib/explore-service";
import { getSessionOrMock } from "../../lib/mock-session";
import { errors, ok } from "../../lib/response";
import { handleExploreServiceError } from "./errors";

const updateRoute = new Hono().post("/", zValidator("json", updateExploreWorkSchema), async (c) => {
  const session = await getSessionOrMock(c);
  if (!session) {
    return errors.unauthorized(c);
  }

  try {
    const work = await updateExploreWork(session.user.id, c.req.valid("json"));
    return ok(c, { work });
  } catch (error) {
    return handleExploreServiceError(c, error);
  }
});

export default updateRoute;
