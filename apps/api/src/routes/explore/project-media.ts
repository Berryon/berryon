import { zValidator } from "@hono/zod-validator";
import { listExploreProjectMediaSchema } from "@repo/shared";
import { Hono } from "hono";
import { listExploreProjectMedia } from "../../lib/explore-service";
import { getSessionOrMock } from "../../lib/mock-session";
import { errors, ok } from "../../lib/response";
import { handleExploreServiceError } from "./errors";

const projectMediaRoute = new Hono().post(
  "/",
  zValidator("json", listExploreProjectMediaSchema),
  async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) {
      return errors.unauthorized(c);
    }

    try {
      const data = await listExploreProjectMedia(session.user.id, c.req.valid("json"));
      return ok(c, data);
    } catch (error) {
      return handleExploreServiceError(c, error);
    }
  },
);

export default projectMediaRoute;
