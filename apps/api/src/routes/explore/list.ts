import { zValidator } from "@hono/zod-validator";
import { listExploreWorksSchema } from "@repo/shared";
import { Hono } from "hono";
import { listExploreWorks } from "../../lib/explore-service";
import { ok } from "../../lib/response";

const listRoute = new Hono().post("/", zValidator("json", listExploreWorksSchema), async (c) => {
  const result = await listExploreWorks(c.req.valid("json"));
  return ok(c, result);
});

export default listRoute;
