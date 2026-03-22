import { Hono } from "hono";
import cancelRoute from "./cancel";
import listRoute from "./list";
import retryRoute from "./retry";
import statusRoute from "./status";

const generationTasksRoute = new Hono()
  .route("/list", listRoute)
  .route("/status", statusRoute)
  .route("/cancel", cancelRoute)
  .route("/retry", retryRoute);

export default generationTasksRoute;
