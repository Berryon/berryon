/**
 * Agent Events Route
 * GET / — Fetch Agent Runtime v2 events by project or run
 */

import { and, asc, eq } from "drizzle-orm";
import { Hono } from "hono";
import { z } from "zod";
import { db } from "../../db";
import { agentEvents, agentRuns } from "../../db/schema";
import { getSessionOrMock } from "../../lib/mock-session";
import { errors, ok } from "../../lib/response";
import { verifyProjectAccess } from "../ai-images/helpers";
import { stripServerGenerationTaskClaims } from "./protocol-guard";

const eventsQuerySchema = z
  .object({
    projectId: z.guid().optional(),
    runId: z.guid().optional(),
  })
  .refine((value) => Boolean(value.projectId) !== Boolean(value.runId), {
    message: "Provide exactly one of projectId or runId",
  });

const eventsRoute = new Hono();

function mapEvent(row: typeof agentEvents.$inferSelect) {
  const payload = sanitizeEventPayload(row);
  if (!payload) return null;
  return {
    id: row.id,
    runId: row.runId,
    createdAt: row.createdAt,
    type: row.type,
    payload,
  };
}

function sanitizeEventPayload(row: typeof agentEvents.$inferSelect) {
  if (row.type !== "text_segment") return row.payload;
  const payload = row.payload as { role?: unknown; text?: unknown };
  if (
    payload.role !== "assistant" ||
    typeof payload.text !== "string" ||
    !payload.text.toLowerCase().includes("[generation task")
  ) {
    return row.payload;
  }
  const text = stripServerGenerationTaskClaims(payload.text);
  return text ? { ...payload, text } : null;
}

function mapEvents(rows: Array<typeof agentEvents.$inferSelect>) {
  return rows.map(mapEvent).filter((event): event is NonNullable<typeof event> => Boolean(event));
}

eventsRoute.get("/", async (c) => {
  const session = await getSessionOrMock(c);
  if (!session) return errors.unauthorized(c);

  const parsed = eventsQuerySchema.safeParse({
    projectId: c.req.query("projectId"),
    runId: c.req.query("runId"),
  });
  if (!parsed.success) return errors.badRequest(c, "Invalid agent events query");

  if (parsed.data.projectId) {
    const { error } = await verifyProjectAccess(c, parsed.data.projectId, session.user.id);
    if (error) return error;

    const latestRun = await db.query.agentRuns.findFirst({
      columns: { id: true },
      where: and(
        eq(agentRuns.projectId, parsed.data.projectId),
        eq(agentRuns.userId, session.user.id),
      ),
      orderBy: (runs, { desc }) => [desc(runs.createdAt), desc(runs.id)],
    });

    const rows = latestRun
      ? await db
          .select()
          .from(agentEvents)
          .where(
            and(
              eq(agentEvents.projectId, parsed.data.projectId),
              eq(agentEvents.userId, session.user.id),
              eq(agentEvents.runId, latestRun.id),
            ),
          )
          .orderBy(asc(agentEvents.sequence))
      : [];

    return ok(c, { events: mapEvents(rows) });
  }

  const runId = parsed.data.runId;
  if (!runId) return errors.badRequest(c, "Invalid agent events query");

  const run = await db.query.agentRuns.findFirst({
    columns: { id: true, projectId: true },
    where: eq(agentRuns.id, runId),
  });
  if (!run) return errors.notFound(c, "Agent run not found");

  const { error } = await verifyProjectAccess(c, run.projectId, session.user.id);
  if (error) return error;

  const rows = await db
    .select()
    .from(agentEvents)
    .where(and(eq(agentEvents.runId, run.id), eq(agentEvents.userId, session.user.id)))
    .orderBy(asc(agentEvents.sequence));

  return ok(c, { events: mapEvents(rows) });
});

export default eventsRoute;
