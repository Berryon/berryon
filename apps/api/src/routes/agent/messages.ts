/**
 * Agent Messages Route
 * GET /  — Fetch project chat history
 * DELETE / — Clear project chat history
 */

import { asc, eq } from "drizzle-orm";
import { Hono } from "hono";
import { z } from "zod";
import { db } from "../../db";
import { agentMessages } from "../../db/schema";
import { getSessionOrMock } from "../../lib/mock-session";
import { errors, ok } from "../../lib/response";
import { verifyProjectAccess } from "../ai-images/helpers";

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

  const messages = await db
    .select({
      id: agentMessages.id,
      role: agentMessages.role,
      content: agentMessages.content,
      createdAt: agentMessages.createdAt,
    })
    .from(agentMessages)
    .where(eq(agentMessages.projectId, projectId))
    .orderBy(asc(agentMessages.createdAt));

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

  const result = await db
    .delete(agentMessages)
    .where(eq(agentMessages.projectId, projectId))
    .returning({ id: agentMessages.id });

  return ok(c, { deleted: result.length });
});

export default messagesRoute;
