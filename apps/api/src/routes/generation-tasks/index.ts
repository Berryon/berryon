import { Hono } from "hono";
import batchRoute from "./batch";
import queryRoute from "./query";
import streamRoute from "./stream";

const generationTasksRoute = new Hono()
  .route("/batch", batchRoute)
  .route("/", queryRoute)
  .route("/", streamRoute);

export default generationTasksRoute;
