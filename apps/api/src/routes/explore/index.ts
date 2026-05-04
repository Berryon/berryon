import { Hono } from "hono";
import detailRoute from "./detail";
import listRoute from "./list";
import openAsCanvasRoute from "./open-as-canvas";
import publishRoute from "./publish";
import remixRoute from "./remix";
import saveRoute from "./save";

const exploreRoute = new Hono()
  .route("/list", listRoute)
  .route("/detail", detailRoute)
  .route("/publish", publishRoute)
  .route("/save", saveRoute)
  .route("/remix", remixRoute)
  .route("/open-as-canvas", openAsCanvasRoute);

export default exploreRoute;
