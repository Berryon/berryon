import { zValidator } from "@hono/zod-validator";
import { getExploreWorkDetailSchema } from "@repo/shared";
import { Hono } from "hono";
import { getExploreWorkDetail } from "../../lib/explore-service";
import { errors, ok } from "../../lib/response";

const detailRoute = new Hono().post(
  "/",
  zValidator("json", getExploreWorkDetailSchema),
  async (c) => {
    const work = await getExploreWorkDetail(c.req.valid("json"));
    if (!work) {
      return errors.notFound(c);
    }

    return ok(c, { work });
  },
);

export default detailRoute;
