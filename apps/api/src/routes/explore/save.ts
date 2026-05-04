import { zValidator } from "@hono/zod-validator";
import { saveExploreWorkSchema } from "@repo/shared";
import { Hono } from "hono";
import { saveExploreWork } from "../../lib/explore-service";
import { getSessionOrMock } from "../../lib/mock-session";
import { errors, ok } from "../../lib/response";
import { handleExploreServiceError } from "./errors";

const saveRoute = new Hono().post("/", zValidator("json", saveExploreWorkSchema), async (c) => {
  const session = await getSessionOrMock(c);
  if (!session) {
    return errors.unauthorized(c);
  }

  try {
    const result = await saveExploreWork(session.user.id, c.req.valid("json"));
    return ok(c, result);
  } catch (error) {
    return handleExploreServiceError(c, error);
  }
});

export default saveRoute;
