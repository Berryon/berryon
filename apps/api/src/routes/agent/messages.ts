/**
 * Agent Messages Route
 * GET /  — Fetch project chat history
 * DELETE / — Clear project chat history
 */

import type { AgentMessageSegment } from "@repo/shared";
import { and, eq } from "drizzle-orm";
import { Hono } from "hono";
import { z } from "zod";
import { db } from "../../db";
import { agentMessages, agentRuns, projectAgentMemories } from "../../db/schema";
import { lockAgentChatQuota, retainClearedRunAdmissions } from "../../lib/agent-chat-rate-limit";
import { appLogger } from "../../lib/logger";
import { getSessionOrMock } from "../../lib/mock-session";
import { errors, ok } from "../../lib/response";
import { verifyProjectAccess } from "../ai-images/helpers";
import { deleteAgentRequestSnapshot, isAgentRequestSnapshotRef } from "./agent-log-store";
import {
  AGENT_MESSAGE_PAGE_LIMIT_MAX,
  type AgentMessagePageCursor,
  loadAgentMessagePage,
} from "./message-history";
import { stripServerGenerationTaskClaims } from "./protocol-guard";

const messageCursorSchema = z.object({
  createdAt: z.string(),
  id: z.guid(),
});

const querySchema = z.object({
  projectId: z.guid(),
  direction: z.enum(["older", "newer"]).default("older"),
  limit: z.coerce.number().int().min(1).max(AGENT_MESSAGE_PAGE_LIMIT_MAX).optional(),
  cursor: z
    .string()
    .optional()
    .transform((raw, ctx): AgentMessagePageCursor | undefined => {
      if (raw === undefined) return undefined;
      try {
        const parsed: unknown = JSON.parse(raw);
        const result = messageCursorSchema.safeParse(parsed);
        if (!result.success) {
          ctx.addIssue({ code: "custom", message: "Invalid cursor" });
          return z.NEVER;
        }
        return result.data;
      } catch {
        ctx.addIssue({ code: "custom", message: "Invalid cursor" });
        return z.NEVER;
      }
    }),
});

const messagesRoute = new Hono();
const messagesLogger = appLogger.child({ component: "agent-messages" });

// GET / — Fetch chat history for a project
messagesRoute.get("/", async (c) => {
  const session = await getSessionOrMock(c);
  if (!session) return errors.unauthorized(c);

  const parsed = querySchema.safeParse({
    projectId: c.req.query("projectId"),
    direction: c.req.query("direction"),
    limit: c.req.query("limit"),
    cursor: c.req.query("cursor"),
  });
  if (!parsed.success) return errors.badRequest(c, "Invalid messages query");

  const { projectId, direction, limit, cursor } = parsed.data;
  const { error } = await verifyProjectAccess(c, projectId, session.user.id);
  if (error) return error;

  const page = await loadAgentMessagePage(projectId, { direction, limit, cursor });

  return ok(c, {
    messages: page.messages.map(sanitizeStoredMessage),
    nextCursor: page.nextCursor,
    hasMore: page.hasMore,
  });
});

// DELETE / — Clear chat history for a project
messagesRoute.delete("/", async (c) => {
  const session = await getSessionOrMock(c);
  if (!session) return errors.unauthorized(c);

  const parsed = querySchema.safeParse({ projectId: c.req.query("projectId") });
  if (!parsed.success) return errors.badRequest(c, "Invalid projectId");

  const { projectId } = parsed.data;
  const { error } = await verifyProjectAccess(c, projectId, session.user.id);
  if (error) return error;

  const result = await db.transaction(async (tx) => {
    await lockAgentChatQuota(tx, session.user.id);
    await retainClearedRunAdmissions(tx, session.user.id, projectId);
    await tx.delete(projectAgentMemories).where(eq(projectAgentMemories.projectId, projectId));
    const deletedRuns = await tx
      .delete(agentRuns)
      .where(and(eq(agentRuns.projectId, projectId), eq(agentRuns.userId, session.user.id)))
      .returning({ id: agentRuns.id, requestSnapshot: agentRuns.requestSnapshot });

    const deletedMessages = await tx
      .delete(agentMessages)
      .where(and(eq(agentMessages.projectId, projectId), eq(agentMessages.userId, session.user.id)))
      .returning({ id: agentMessages.id });

    return {
      deleted: deletedMessages.length,
      deletedRuns: deletedRuns.length,
      requestSnapshots: deletedRuns
        .map((run) => run.requestSnapshot)
        .filter(isAgentRequestSnapshotRef),
    };
  });

  const deletions = await Promise.allSettled(
    result.requestSnapshots.map(deleteAgentRequestSnapshot),
  );
  const failedSnapshotDeletes = deletions.filter(
    (deletion) => deletion.status === "rejected",
  ).length;
  if (failedSnapshotDeletes > 0) {
    messagesLogger.warn(
      { projectId, failedSnapshotDeletes },
      "failed to delete agent request snapshots",
    );
  }

  return ok(c, { deleted: result.deleted, deletedRuns: result.deletedRuns });
});

function sanitizeStoredMessage<T extends { role: string; content: AgentMessageSegment[] }>(
  message: T,
): T {
  if (message.role !== "assistant") return message;
  const content = message.content.flatMap((segment) => {
    if (segment.type !== "text" || !segment.content.toLowerCase().includes("[generation task")) {
      return [segment];
    }
    const sanitized = stripServerGenerationTaskClaims(segment.content);
    return sanitized ? [{ ...segment, content: sanitized }] : [];
  });
  return { ...message, content };
}

export default messagesRoute;
