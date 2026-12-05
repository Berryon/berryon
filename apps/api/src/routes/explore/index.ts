import { Hono } from "hono";
import categoriesRoute from "./categories";
import deleteRoute from "./delete";
import detailRoute from "./detail";
import listRoute from "./list";
import openAsCanvasRoute from "./open-as-canvas";
import projectMediaRoute from "./project-media";
import publishRoute from "./publish";
import remixRoute from "./remix";
import saveRoute from "./save";
import updateRoute from "./update";
import updateAssetsRoute from "./update-assets";

const exploreRoute = new Hono()
  .route("/categories", categoriesRoute)
  .route("/list", listRoute)
  .route("/detail", detailRoute)
  .route("/publish", publishRoute)
  .route("/update", updateRoute)
  .route("/project-media", projectMediaRoute)
  .route("/update-assets", updateAssetsRoute)
  .route("/delete", deleteRoute)
  .route("/save", saveRoute)
  .route("/remix", remixRoute)
  .route("/open-as-canvas", openAsCanvasRoute);

export default exploreRoute;
