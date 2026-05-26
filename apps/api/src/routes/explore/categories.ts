import { Hono } from "hono";
import { listActiveExploreCategories } from "../../lib/explore-category-service";
import { ok } from "../../lib/response";

const categoriesRoute = new Hono().post("/", async (c) => {
  const categories = await listActiveExploreCategories();
  return ok(c, { categories });
});

export default categoriesRoute;
