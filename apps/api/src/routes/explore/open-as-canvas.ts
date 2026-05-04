import { zValidator } from "@hono/zod-validator";
import { getExploreWorkDetailSchema } from "@repo/shared";
import { Hono } from "hono";
import { getSessionOrMock } from "../../lib/mock-session";
import { err, errors } from "../../lib/response";

const openAsCanvasRoute = new Hono().post(
  "/",
  zValidator("json", getExploreWorkDetailSchema),
  async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) {
      return errors.unauthorized(c);
    }

    return err(c, 501, "Open as Canvas is not available yet", "NOT_IMPLEMENTED");
  },
);

export default openAsCanvasRoute;
