import { Hono } from "hono";
import { canvasRoute } from "./canvas";
import { crudRoute } from "./crud";
import { foldersRoute } from "./folders";
import { presignRoute } from "./presign";
import { usageRoute } from "./usage";

export const assetsRoute = new Hono()
  .route("/presign", presignRoute)
  .route("/folders", foldersRoute)
  .route("/usage", usageRoute)
  .route("/", canvasRoute)
  .route("/", crudRoute);
