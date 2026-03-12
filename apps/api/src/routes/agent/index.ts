/**
 * Agent Route
 * AI agent chat and canvas interaction endpoints
 */

import { Hono } from "hono";
import chatRoute from "./chat";
import expandScriptRoute from "./expand-script";
import extractAssetsRoute from "./extract-assets";
import generateStoryboardTableRoute from "./generate-storyboard-table";
import messagesRoute from "./messages";
import parseScriptRoute from "./parse-script";

const agentRoute = new Hono()
  .route("/chat", chatRoute)
  .route("/messages", messagesRoute)
  .route("/parse-script", parseScriptRoute)
  .route("/expand-script", expandScriptRoute)
  .route("/generate-storyboard-table", generateStoryboardTableRoute)
  .route("/extract-assets", extractAssetsRoute);

export default agentRoute;
