/**
 * Agent Route
 * AI agent chat and canvas interaction endpoints
 */

import { Hono } from "hono";
import chatRoute from "./chat";
import messagesRoute from "./messages";

const agentRoute = new Hono().route("/chat", chatRoute).route("/messages", messagesRoute);

export default agentRoute;
