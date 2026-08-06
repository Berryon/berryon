import { zValidator } from "@hono/zod-validator";
import {
  adminAgentConversationDetailInputSchema,
  adminAgentConversationListInputSchema,
  adminAgentConversationProjectDetailInputSchema,
  adminAgentConversationProjectListInputSchema,
} from "@repo/shared";
import { Hono } from "hono";
import { appLogger } from "../lib/logger";
import { getSessionOrMock } from "../lib/mock-session";
import { errors, ok } from "../lib/response";
import { requireAdmin } from "../middleware/admin";
import {
  getAdminAgentConversationProjectDetail,
  listAdminAgentConversationProjects,
} from "./admin-agent-conversation-project-service";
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
  )
  .post(
    "/projects",
    requireAdmin,
    zValidator("json", adminAgentConversationProjectListInputSchema),
    async (c) => {
      const result = await listAdminAgentConversationProjects(c.req.valid("json"));
      return ok(c, result);
    },
  )
  .post(
    "/project-detail",
    requireAdmin,
    zValidator("json", adminAgentConversationProjectDetailInputSchema),
    async (c) => {
      const { projectId, toolFilter } = c.req.valid("json");
      const session = await getSessionOrMock(c);
      if (!session) return errors.unauthorized(c);

      const detail = await getAdminAgentConversationProjectDetail(projectId, toolFilter);
      if (!detail) return errors.notFound(c, "Project not found");

      appLogger.info(
        { actorUserId: session.user.id, projectId },
        "admin Agent project conversation read",
      );
      return ok(c, detail);
    },
  );

export default adminAgentConversationsRoute;
