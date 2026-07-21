import { zValidator } from "@hono/zod-validator";
import {
  adminAgentConversationDetailInputSchema,
  adminAgentConversationListInputSchema,
} from "@repo/shared";
import { Hono } from "hono";
import { appLogger } from "../lib/logger";
import { getSessionOrMock } from "../lib/mock-session";
import { errors, ok } from "../lib/response";
import { requireAdmin } from "../middleware/admin";
import {
  getAdminAgentConversationDetail,
  listAdminAgentConversations,
} from "./admin-agent-conversation-service";

const adminAgentConversationsRoute = new Hono()
  .post(
    "/list",
    requireAdmin,
    zValidator("json", adminAgentConversationListInputSchema),
    async (c) => {
      const result = await listAdminAgentConversations(c.req.valid("json"));
      return ok(c, result);
    },
  )
  .post(
    "/detail",
    requireAdmin,
    zValidator("json", adminAgentConversationDetailInputSchema),
    async (c) => {
      const { runId } = c.req.valid("json");
      const session = await getSessionOrMock(c);
      if (!session) return errors.unauthorized(c);

      const detail = await getAdminAgentConversationDetail(runId);
      if (!detail) return errors.notFound(c, "Agent Run not found");

      appLogger.info(
        { actorUserId: session.user.id, runId, targetUserId: detail.run.user.id },
        "admin Agent conversation detail read",
      );
      return ok(c, detail);
    },
  );

export default adminAgentConversationsRoute;
