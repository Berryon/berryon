import { zValidator } from "@hono/zod-validator";
import { remixExploreAssetSchema } from "@repo/shared";
import { Hono } from "hono";
import { getRemixPayload } from "../../lib/explore-service";
import { getSessionOrMock } from "../../lib/mock-session";
import { errors, ok } from "../../lib/response";
import { handleExploreServiceError } from "./errors";

const remixRoute = new Hono().post("/", zValidator("json", remixExploreAssetSchema), async (c) => {
  const session = await getSessionOrMock(c);
  if (!session) {
    return errors.unauthorized(c);
  }

  try {
    const result = await getRemixPayload(session.user.id, c.req.valid("json"));
    return ok(c, result);
  } catch (error) {
    return handleExploreServiceError(c, error);
  }
});

export default remixRoute;
