import { Hono } from "hono";
import browseRoute from "./browse";
import cancelRoute from "./cancel";
import deleteRoute from "./delete";
import eventsRoute from "./events";
import retryRoute from "./retry";
import statusRoute from "./status";

const generationTasksRoute = new Hono()
  .route("/browse", browseRoute)
  .route("/status", statusRoute)
  .route("/events", eventsRoute)
  .route("/cancel", cancelRoute)
  .route("/retry", retryRoute)
  .route("/delete", deleteRoute);

export default generationTasksRoute;
