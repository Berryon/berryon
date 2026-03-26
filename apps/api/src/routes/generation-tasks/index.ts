import { Hono } from "hono";
import browseRoute from "./browse";
import cancelRoute from "./cancel";
import retryRoute from "./retry";
import statusRoute from "./status";

const generationTasksRoute = new Hono()
  .route("/browse", browseRoute)
  .route("/status", statusRoute)
  .route("/cancel", cancelRoute)
  .route("/retry", retryRoute);

export default generationTasksRoute;
