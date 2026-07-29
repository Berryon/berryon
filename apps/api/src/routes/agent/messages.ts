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
import { getSessionOrMock } from "../../lib/mock-session";
import { errors, ok } from "../../lib/response";
import { verifyProjectAccess } from "../ai-images/helpers";
import { loadAgentMessageHistory } from "./message-history";
import { stripServerGenerationTaskClaims } from "./protocol-guard";

const querySchema = z.object({
  projectId: z.string().uuid(),
});

const messagesRoute = new Hono();

// GET / — Fetch chat history for a project
messagesRoute.get("/", async (c) => {
  const session = await getSessionOrMock(c);
  if (!session) return errors.unauthorized(c);

  const parsed = querySchema.safeParse({ projectId: c.req.query("projectId") });
  if (!parsed.success) return errors.badRequest(c, "Invalid projectId");

  const { projectId } = parsed.data;
  const { error } = await verifyProjectAccess(c, projectId, session.user.id);
  if (error) return error;

  const messages = (await loadAgentMessageHistory(projectId)).map(sanitizeStoredMessage);

  return ok(c, { messages });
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
    await tx.delete(projectAgentMemories).where(eq(projectAgentMemories.projectId, projectId));

    const deletedMessages = await tx
      .delete(agentMessages)
      .where(and(eq(agentMessages.projectId, projectId), eq(agentMessages.userId, session.user.id)))
      .returning({ id: agentMessages.id });

    const deletedRuns = await tx
      .delete(agentRuns)
      .where(and(eq(agentRuns.projectId, projectId), eq(agentRuns.userId, session.user.id)))
      .returning({ id: agentRuns.id });

    return {
      deleted: deletedMessages.length,
      deletedRuns: deletedRuns.length,
    };
  });

  return ok(c, result);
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
