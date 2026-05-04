import { zValidator } from "@hono/zod-validator";
import { saveExploreWorkSchema } from "@repo/shared";
import { Hono } from "hono";
import { ExploreServiceError, saveExploreWork } from "../../lib/explore-service";
import { getSessionOrMock } from "../../lib/mock-session";
import { errors, ok } from "../../lib/response";

const saveRoute = new Hono().post("/", zValidator("json", saveExploreWorkSchema), async (c) => {
  const session = await getSessionOrMock(c);
  if (!session) {
    return errors.unauthorized(c);
  }

  try {
    const result = await saveExploreWork(session.user.id, c.req.valid("json"));
    return ok(c, result);
  } catch (error) {
    if (error instanceof ExploreServiceError) {
      return errors.notFound(c, error.message);
    }
    throw error;
  }
});

export default saveRoute;
