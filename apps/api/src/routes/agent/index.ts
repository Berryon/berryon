import { deliverableRoutes } from "./deliverables/routes";
/**
 * Agent Route
 * AI agent chat and canvas interaction endpoints
 */

import { Hono } from "hono";
import { ok } from "../../lib/response";
import actionsRoute from "./actions";
import chatRoute from "./chat";
import eventsRoute from "./events";
import expandScriptRoute from "./expand-script";
import extractAssetsRoute from "./extract-assets";
import flowAiRoute from "./flow-ai";
import generateStoryboardTableRoute from "./generate-storyboard-table";
import messagesRoute from "./messages";
import questionsRoute from "./questions";
import { getProductSkillCatalog } from "./skill-registry";
import steerRoute from "./steer";

const agentRoute = new Hono()
  .route("/", deliverableRoutes)
  .post("/skills/list", (c) => ok(c, { skills: getProductSkillCatalog() }))
  .route("/chat", chatRoute)
  .route("/questions", questionsRoute)
  .route("/steer", steerRoute)
  .route("/actions", actionsRoute)
  .route("/events", eventsRoute)
  .route("/messages", messagesRoute)
  .route("/expand-script", expandScriptRoute)
  .route("/flow", flowAiRoute)
  .route("/generate-storyboard-table", generateStoryboardTableRoute)
  .route("/extract-assets", extractAssetsRoute);

export default agentRoute;
