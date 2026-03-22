import { Hono } from "hono";
import cancelRoute from "./cancel";
import historyRoute from "./history";
import listRoute from "./list";
import retryRoute from "./retry";
import statusRoute from "./status";

const generationTasksRoute = new Hono()
  .route("/history", historyRoute)
  .route("/list", listRoute)
  .route("/status", statusRoute)
  .route("/cancel", cancelRoute)
  .route("/retry", retryRoute);

export default generationTasksRoute;
