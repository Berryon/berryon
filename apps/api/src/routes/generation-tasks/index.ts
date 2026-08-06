import { Hono } from "hono";
import browseRoute from "./browse";
import cancelRoute from "./cancel";
import deleteRoute from "./delete";
import retryRoute from "./retry";
import statusRoute from "./status";
import submitRoute from "./submit";

const generationTasksRoute = new Hono()
  .route("/browse", browseRoute)
  .route("/status", statusRoute)
  .route("/cancel", cancelRoute)
  .route("/retry", retryRoute)
  .route("/submit", submitRoute)
  .route("/delete", deleteRoute);

export default generationTasksRoute;
