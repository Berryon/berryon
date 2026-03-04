/**
 * Agent Route
 * AI agent chat and canvas interaction endpoints
 */

import { Hono } from "hono";
import chatRoute from "./chat";

const agentRoute = new Hono().route("/chat", chatRoute);

export default agentRoute;
