/**
 * Agent Route
 * AI agent chat and canvas interaction endpoints
 */

import { Hono } from "hono";
import actionsRoute from "./actions";
import chatRoute from "./chat";
import eventsRoute from "./events";
import expandScriptRoute from "./expand-script";
import extractAssetsRoute from "./extract-assets";
import generateStoryboardTableRoute from "./generate-storyboard-table";
import messagesRoute from "./messages";

const agentRoute = new Hono()
  .route("/chat", chatRoute)
  .route("/actions", actionsRoute)
  .route("/events", eventsRoute)
  .route("/messages", messagesRoute)
  .route("/expand-script", expandScriptRoute)
  .route("/generate-storyboard-table", generateStoryboardTableRoute)
  .route("/extract-assets", extractAssetsRoute);

export default agentRoute;
