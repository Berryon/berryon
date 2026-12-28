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
import flowAiRoute from "./flow-ai";
import flowChatRoute from "./flow-chat";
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
  .route("/flow/chat", flowChatRoute)
  .route("/flow", flowAiRoute);

export default agentRoute;
