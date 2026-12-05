import { zValidator } from "@hono/zod-validator";
import { deleteExploreWorkSchema } from "@repo/shared";
import { Hono } from "hono";
import { deleteExploreWork } from "../../lib/explore-service";
import { getSessionOrMock } from "../../lib/mock-session";
import { errors, ok } from "../../lib/response";
import { handleExploreServiceError } from "./errors";

const deleteRoute = new Hono().post("/", zValidator("json", deleteExploreWorkSchema), async (c) => {
  const session = await getSessionOrMock(c);
  if (!session) {
    return errors.unauthorized(c);
  }

  try {
    const data = await deleteExploreWork(session.user.id, c.req.valid("json").workId);
    return ok(c, data);
  } catch (error) {
    return handleExploreServiceError(c, error);
  }
});

export default deleteRoute;
