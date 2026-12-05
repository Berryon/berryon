import { zValidator } from "@hono/zod-validator";
import { updateExploreAssetsSchema } from "@repo/shared";
import { Hono } from "hono";
import { updateExploreAssets } from "../../lib/explore-service";
import { getSessionOrMock } from "../../lib/mock-session";
import { errors, ok } from "../../lib/response";
import { handleExploreServiceError } from "./errors";

const updateAssetsRoute = new Hono().post(
  "/",
  zValidator("json", updateExploreAssetsSchema),
  async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) {
      return errors.unauthorized(c);
    }

    try {
      const work = await updateExploreAssets(session.user.id, c.req.valid("json"), c.var.r2Service);
      return ok(c, { work });
    } catch (error) {
      return handleExploreServiceError(c, error);
    }
  },
);

export default updateAssetsRoute;
