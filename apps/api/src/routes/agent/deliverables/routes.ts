import { randomUUID } from "node:crypto";
import { zValidator } from "@hono/zod-validator";
import {
  deliverableQuoteRequestSchema,
  deliverableToolInputSchema,
  isSkillCreationRequest,
} from "@repo/shared";
import { and, eq, isNull } from "drizzle-orm";
import { type Context, Hono } from "hono";
import { streamSSE } from "hono/streaming";
import { z } from "zod";
import { db } from "../../../db";
import { deliverables, projects } from "../../../db/schema";
import { requiresGenerationClearance } from "../../../lib/generation-clearance-policy";
import { getGenerationClearanceExpiry } from "../../../lib/generation-clearance-service";
import { GenerationTaskSubmissionError } from "../../../lib/generation-task-service-helpers";
import { getSessionOrMock } from "../../../lib/mock-session";
import { err, errors, ok } from "../../../lib/response";
import { requireGenerationClearance } from "../../../middleware/generation-clearance";
import { startAgentRun } from "../agent-run-persistence";
import type { ChatRequest } from "../chat";
import { getProductSkillMetadata } from "../skill-registry";
import { redo, resumeRemaining, statusTx } from "./ledger";
import { fingerprint, prepareQuote, reject } from "./plan";

const packScope = z.strictObject({ projectId: z.guid(), deliverableId: z.guid() });
const scopeSchema = deliverableToolInputSchema.extend({ projectId: z.guid() });
export const deliverableRoutes = new Hono()
  .onError((e, c) => {
    if (e instanceof GenerationTaskSubmissionError)
      return err(c, e.status, e.message, e.code, undefined, e.details);
    throw e;
  })
  .post("/skills/quote", zValidator("json", deliverableQuoteRequestSchema), async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) return errors.unauthorized(c);
    const { quote, eligible, availableCredits } = await prepareQuote(
      session.user.id,
      c.req.valid("json"),
    );
    return ok(c, { ...quote, eligible, availableCredits });
  })
  .post(
    "/deliverables/status",
    zValidator("json", z.strictObject({ projectId: z.guid(), deliverableId: z.guid().optional() })),
    async (c) => {
      const session = await getSessionOrMock(c);
      if (!session) return errors.unauthorized(c);
      const input = c.req.valid("json");
      const results = await db.transaction(
        async (tx) => {
          const packs = await tx
            .select({ pack: deliverables })
            .from(deliverables)
            .innerJoin(
              projects,
              and(
                eq(projects.id, deliverables.projectId),
                eq(projects.userId, deliverables.userId),
                isNull(projects.deletedAt),
              ),
            )
            .where(
              and(
                eq(deliverables.projectId, input.projectId),
                eq(deliverables.userId, session.user.id),
                input.deliverableId ? eq(deliverables.id, input.deliverableId) : undefined,
              ),
            )
            .orderBy(deliverables.createdAt);
          return Promise.all(packs.map(({ pack }) => statusTx(tx, pack)));
        },
        { isolationLevel: "repeatable read", accessMode: "read only" },
      );
      return ok(c, { deliverables: results });
    },
  )
  .post("/deliverables/quote-remaining", zValidator("json", packScope), async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) return errors.unauthorized(c);
    return ok(c, await resumeRemaining({ ...c.req.valid("json"), userId: session.user.id }));
  })
  .post(
    "/deliverables/resume",
    requireGenerationClearance("app"),
    zValidator("json", packScope.extend({ quoteToken: z.string().min(1).max(256) })),
    async (c) => {
      const session = await getSessionOrMock(c);
      if (!session) return errors.unauthorized(c);
      const { quoteToken, ...scope } = c.req.valid("json");
      return ok(c, await resumeRemaining({ ...scope, userId: session.user.id }, quoteToken));
    },
  )
  .post("/deliverables/quote-retry", zValidator("json", scopeSchema), async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) return errors.unauthorized(c);
    const { projectId, deliverableId, slotKey } = c.req.valid("json");
    return ok(c, await redo({ userId: session.user.id, projectId, deliverableId }, slotKey));
  })
  .post(
    "/deliverables/retry",
    requireGenerationClearance("app"),
    zValidator("json", scopeSchema.extend({ quoteToken: z.string().min(1).max(256) })),
    async (c) => {
      const session = await getSessionOrMock(c);
      if (!session) return errors.unauthorized(c);
      const { projectId, deliverableId, slotKey, quoteToken } = c.req.valid("json");
      return ok(
        c,
        await redo({ userId: session.user.id, projectId, deliverableId }, slotKey, quoteToken),
      );
    },
  );

export async function submitQuotedChat(
  c: Context,
  body: ChatRequest,
  userId: string,
  sessionId: string,
) {
  if (
    !body.clientSubmissionId ||
    !body.selectedSkillVersion ||
    !body.selectedSkillId ||
    !body.quoteToken ||
    !body.roleBindings
  )
    return errors.badRequest(c, "Choose the skill version and approve its quote");
  const text = body.content
    ? body.content.flatMap((p) => (p.type === "text" ? [p.content] : [])).join(" ")
    : body.message;
  if (!isSkillCreationRequest(text))
    return errors.badRequest(c, "A create turn is required to spend the quote");
  const input = {
    skillId: body.selectedSkillId,
    version: body.selectedSkillVersion,
    roleBindings: body.roleBindings,
    direction: body.direction ?? "",
  };
  if (
    (await requiresGenerationClearance(userId, sessionId, "app")).required &&
    !(await getGenerationClearanceExpiry({ userId, sessionId }))
  )
    return err(c, 403, "Generation verification required", "GENERATION_CLEARANCE_REQUIRED");
  const { snapshot, slots, quote } = await prepareQuote(
    userId,
    input,
    body.quoteToken,
    body.projectId,
  );
  const metadata = getProductSkillMetadata([snapshot])[0]!;
  const content = body.persistedContent.filter((s) => s.type !== "skill");
  const message = `0 of ${slots.length} ready.`;
  const run = await startAgentRun({
    runId: randomUUID(),
    projectId: body.projectId,
    userId,
    model: "deliverable",
    selectedSkillId: snapshot.id,
    clientSubmissionId: body.clientSubmissionId,
    skillSnapshot: snapshot,
    userMessage: {
      text: body.message,
      content: [...content, { type: "skill", skill: metadata, source: "user_selected" }],
    },
    assistantCompletion: { text: message, content: [{ type: "text", content: message }] },
    onCreated: async (tx, runId) => {
      if (Date.parse(quote.expiresAt) <= Date.now()) reject("Quote expired", "QUOTE_CHANGED", 409);
      const [project] = await tx
        .select({ id: projects.id })
        .from(projects)
        .where(
          and(
            eq(projects.id, body.projectId),
            eq(projects.userId, userId),
            isNull(projects.deletedAt),
          ),
        )
        .for("share");
      if (!project) reject("Project unavailable", "NOT_FOUND", 404);
      await tx.insert(deliverables).values({
        id: runId,
        submissionId: body.clientSubmissionId!,
        userId,
        projectId: body.projectId,
        snapshot,
        slots,
        quote,
        bindings: input.roleBindings,
        direction: input.direction,
      });
    },
  });
  if (run.duplicate) return recoverChat(c, body, userId, run.runId);
  c.header("X-Agent-Run-Id", run.runId);
  return streamSSE(c, async (stream) => {
    for (const [event, payload] of [
      ["run_started", { runId: run.runId, model: "deliverable" }],
      ["text_segment_start", {}],
      ["message_delta", { text: message }],
      ["text_segment_end", {}],
      ["done", { runId: run.runId, status: "completed" }],
    ] as const)
      await stream.writeSSE({ event, data: JSON.stringify(payload) });
  });
}
export async function recoverChat(c: Context, body: ChatRequest, userId: string, runId: string) {
  const [pack] = await db
    .select()
    .from(deliverables)
    .where(
      and(
        eq(deliverables.id, runId),
        eq(deliverables.projectId, body.projectId),
        eq(deliverables.userId, userId),
      ),
    );
  if (
    !pack ||
    pack.quote.quoteToken !== body.quoteToken ||
    pack.snapshot.version !== body.selectedSkillVersion ||
    pack.snapshot.id !== body.selectedSkillId ||
    fingerprint(pack.bindings) !== fingerprint(body.roleBindings) ||
    pack.direction !== (body.direction ?? "")
  )
    return errors.conflict(c, "Submission already belongs to another plan");
  return ok(c, { runId, deliverableId: pack.id, duplicate: true });
}
