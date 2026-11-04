import { zValidator } from "@hono/zod-validator";
import {
  createFlowTemplateSchema,
  deleteFlowTemplateSchema,
  type FlowTemplateDetail,
  type FlowTemplatePayload,
  type FlowTemplateSummary,
  getFlowTemplateSchema,
  listFlowTemplatesSchema,
  MAX_FLOW_TEMPLATE_PAYLOAD_BYTES,
  PUBLIC_FLOW_TEMPLATES,
  updateFlowTemplateSchema,
} from "@repo/shared";
import { and, count, desc, eq } from "drizzle-orm";
import { Hono } from "hono";
import { db } from "../db";
import { flowTemplates, user } from "../db/schema";
import { getSessionOrMock } from "../lib/mock-session";
import { errors, ok } from "../lib/response";

type FlowTemplateRow = typeof flowTemplates.$inferSelect;
type FlowTemplateSummaryRow = Pick<
  FlowTemplateRow,
  "id" | "name" | "description" | "nodeCount" | "edgeCount" | "createdAt" | "updatedAt"
>;

const MAX_FLOW_TEMPLATES_PER_USER = 50;
const FLOW_TEMPLATE_LIST_LIMIT = 100;

function toFlowTemplateSummary(row: FlowTemplateSummaryRow): FlowTemplateSummary {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    nodeCount: row.nodeCount,
    edgeCount: row.edgeCount,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function toFlowTemplateDetail(row: FlowTemplateRow): FlowTemplateDetail {
  return {
    ...toFlowTemplateSummary(row),
    payload: row.payload as FlowTemplatePayload,
  };
}

/** Serialized payload size guard: the stored template must stay small enough to round-trip. */
function flowTemplatePayloadSize(payload: FlowTemplatePayload): number {
  // Byte length (UTF-8), matching MAX_FLOW_TEMPLATE_PAYLOAD_BYTES and the web extract guard.
  return Buffer.byteLength(JSON.stringify(payload), "utf8");
}

export const flowTemplatesRoute = new Hono()
  /**
   * POST /flow-templates/public
   * Anonymous read-only curated templates: served from the shared package, never from the DB.
   */
  .post("/public", async (c) => ok(c, { items: PUBLIC_FLOW_TEMPLATES }))
  /**
   * POST /flow-templates/list
   * List the owner's templates, newest first. Summaries never include the payload.
   */
  .post("/list", zValidator("json", listFlowTemplatesSchema), async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) return errors.unauthorized(c);

    const rows = await db
      .select({
        id: flowTemplates.id,
        name: flowTemplates.name,
        description: flowTemplates.description,
        nodeCount: flowTemplates.nodeCount,
        edgeCount: flowTemplates.edgeCount,
        createdAt: flowTemplates.createdAt,
        updatedAt: flowTemplates.updatedAt,
      })
      .from(flowTemplates)
      .where(eq(flowTemplates.userId, session.user.id))
      .orderBy(desc(flowTemplates.updatedAt), desc(flowTemplates.id))
      .limit(FLOW_TEMPLATE_LIST_LIMIT);

    return ok(c, { items: rows.map(toFlowTemplateSummary) });
  })

  /**
   * POST /flow-templates/get
   * Load one owner template with its full payload.
   */
  .post("/get", zValidator("json", getFlowTemplateSchema), async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) return errors.unauthorized(c);

    const { id } = c.req.valid("json");
    const [row] = await db
      .select()
      .from(flowTemplates)
      .where(and(eq(flowTemplates.id, id), eq(flowTemplates.userId, session.user.id)));
    if (!row) return errors.notFound(c, "Template not found");

    return ok(c, toFlowTemplateDetail(row));
  })

  /**
   * POST /flow-templates/create
   * Create a template from a validated flow slice. Each user is capped at 50 templates.
   */
  .post("/create", zValidator("json", createFlowTemplateSchema), async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) return errors.unauthorized(c);

    const input = c.req.valid("json");
    if (flowTemplatePayloadSize(input.payload) > MAX_FLOW_TEMPLATE_PAYLOAD_BYTES) {
      return errors.badRequest(
        c,
        `Template payload exceeds ${MAX_FLOW_TEMPLATE_PAYLOAD_BYTES} bytes`,
      );
    }
    const ownerId = session.user.id;

    return db.transaction(async (tx) => {
      // Serialize writes per owner so concurrent creates cannot exceed the 50-template cap.
      const [owner] = await tx
        .select({ id: user.id })
        .from(user)
        .where(eq(user.id, ownerId))
        .for("update");
      if (!owner) return errors.unauthorized(c);

      const [{ value: templateCount }] = await tx
        .select({ value: count() })
        .from(flowTemplates)
        .where(eq(flowTemplates.userId, ownerId));
      if (templateCount >= MAX_FLOW_TEMPLATES_PER_USER) {
        return errors.badRequest(
          c,
          `Templates are limited to ${MAX_FLOW_TEMPLATES_PER_USER} per user`,
        );
      }

      const [created] = await tx
        .insert(flowTemplates)
        .values({
          userId: ownerId,
          name: input.name,
          description: input.description ?? "",
          nodeCount: input.payload.nodes.length,
          edgeCount: input.payload.edges.length,
          payload: input.payload,
        })
        .returning();
      return ok(c, toFlowTemplateDetail(created));
    });
  })

  /**
   * POST /flow-templates/update
   * Rename/redescribe an owner template; the payload is immutable.
   */
  .post("/update", zValidator("json", updateFlowTemplateSchema), async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) return errors.unauthorized(c);

    const input = c.req.valid("json");
    const updates: { name?: string; description?: string; updatedAt: Date } = {
      updatedAt: new Date(),
    };
    if (input.name !== undefined) updates.name = input.name;
    if (input.description !== undefined) updates.description = input.description;

    const [updated] = await db
      .update(flowTemplates)
      .set(updates)
      .where(and(eq(flowTemplates.id, input.id), eq(flowTemplates.userId, session.user.id)))
      .returning({
        id: flowTemplates.id,
        name: flowTemplates.name,
        description: flowTemplates.description,
        nodeCount: flowTemplates.nodeCount,
        edgeCount: flowTemplates.edgeCount,
        createdAt: flowTemplates.createdAt,
        updatedAt: flowTemplates.updatedAt,
      });
    if (!updated) return errors.notFound(c, "Template not found");

    return ok(c, toFlowTemplateSummary(updated));
  })

  /**
   * POST /flow-templates/delete
   * Delete an owner template.
   */
  .post("/delete", zValidator("json", deleteFlowTemplateSchema), async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) return errors.unauthorized(c);

    const { id } = c.req.valid("json");
    const [deleted] = await db
      .delete(flowTemplates)
      .where(and(eq(flowTemplates.id, id), eq(flowTemplates.userId, session.user.id)))
      .returning({ id: flowTemplates.id });
    if (!deleted) return errors.notFound(c, "Template not found");

    return ok(c, { id: deleted.id });
  });

export default flowTemplatesRoute;
