import { zValidator } from "@hono/zod-validator";
import {
  createProjectSchema,
  deleteFlowShowcaseSchema,
  type FlowShowcaseSummary,
  getFlowShowcaseSchema,
  isMediaKey,
  listFlowShowcasesSchema,
  MAX_NODE_FLOW_DOCUMENT_BYTES,
  mediaKeyFromUrl,
  type NodeFlowDocument,
  nodeFlowDocumentSchema,
  publishFlowShowcaseSchema,
  toFlowShowcaseDocument,
  updateFlowShowcaseSchema,
  useFlowShowcaseSchema,
} from "@repo/shared";
import { and, asc, desc, eq, getTableColumns, isNull } from "drizzle-orm";
import { type Context, Hono } from "hono";
import { db } from "../db";
import { flowShowcases, projects } from "../db/schema";
import { createProject } from "../lib/create-project";
import { GenerationTaskSubmissionError } from "../lib/generation-task-service-helpers";
import { assertMediaResourceKeyAccess, mediaResourceKey } from "../lib/media-resource-access";
import { resolveMediaKeys, storeMediaKeys } from "../lib/media-storage-normalize";
import { mediaCdnUrl } from "../lib/media-url";
import { getSessionOrMock } from "../lib/mock-session";
import { err, errors, ok } from "../lib/response";
import { isAdminEmail, requireAdmin } from "../middleware/admin";

const {
  createdBy: _createdBy,
  mediaKeys: _mediaKeys,
  document: _document,
  ...summaryColumns
} = getTableColumns(flowShowcases);
type SummaryRow = Pick<typeof flowShowcases.$inferSelect, keyof typeof summaryColumns>;

function summary(row: SummaryRow): FlowShowcaseSummary {
  return {
    ...row,
    filmUrl: mediaCdnUrl(row.filmUrl),
    coverUrl: mediaCdnUrl(row.coverUrl),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function visibleTo(email: string) {
  return isAdminEmail(email) ? undefined : eq(flowShowcases.visibility, "public");
}

async function snapshot(c: Context, userId: string, projectId: string) {
  const [project] = await db
    .select({ canvasData: projects.canvasData })
    .from(projects)
    .where(
      and(eq(projects.id, projectId), eq(projects.userId, userId), isNull(projects.deletedAt)),
    );
  if (!project) return { error: errors.notFound(c, "Project not found") };

  // Validate the full URL form (including the 256 KiB guard) before stripping history.
  const parsed = nodeFlowDocumentSchema.safeParse(resolveMediaKeys(project.canvasData));
  if (!parsed.success || !parsed.data.nodes.length)
    return { error: errors.badRequest(c, "A valid, non-empty flow project is required") };

  const document = storeMediaKeys(toFlowShowcaseDocument(parsed.data));
  if (Buffer.byteLength(JSON.stringify(document)) > MAX_NODE_FLOW_DOCUMENT_BYTES)
    return { error: errors.badRequest(c, "Showcase document exceeds 256 KiB") };
  const nodeTypeCounts = { text: 0, image: 0, video: 0, audio: 0, playlist: 0 };
  for (const node of document.nodes) nodeTypeCounts[node.type]++;
  return { data: { document, nodeCount: document.nodes.length, nodeTypeCounts } };
}

// Only collect media fields on the sanitized snapshot. Prompts and removed run results
// must never grant access to an object, even if they contain a valid CDN URL.
function showcaseMediaKeys(document: NodeFlowDocument, filmKey: string, coverKey: string) {
  const keys = new Set([filmKey, coverKey]);
  function add(value?: string) {
    if (!value) return;
    const key = isMediaKey(value) ? value : mediaKeyFromUrl(value);
    if (key) keys.add(key);
  }
  for (const node of document.nodes) {
    add(node.media?.url);
    add(node.imageDisplayMetadata?.url);
    for (const part of node.draft.promptParts ?? []) {
      if (part.type !== "asset") continue;
      add(part.media.url);
      add(part.previewUrl);
    }
  }
  for (const shot of document.timeline?.shots ?? []) add(shot.voiceoverUrl);
  add(document.timeline?.audio?.musicUrl);
  return [...keys];
}

export const flowShowcasesRoute = new Hono()
  .onError((error, c) => {
    if (error instanceof GenerationTaskSubmissionError)
      return err(c, error.status, error.message, error.code);
    throw error;
  })
  .post("/list", zValidator("json", listFlowShowcasesSchema), async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) return errors.unauthorized(c);

    const rows = await db
      .select(summaryColumns)
      .from(flowShowcases)
      .where(visibleTo(session.user.email))
      .orderBy(asc(flowShowcases.sortOrder), desc(flowShowcases.createdAt));
    return ok(c, { items: rows.map(summary) });
  })
  .post("/get", zValidator("json", getFlowShowcaseSchema), async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) return errors.unauthorized(c);

    const { id } = c.req.valid("json");
    const [row] = await db
      .select({ ...summaryColumns, document: flowShowcases.document })
      .from(flowShowcases)
      .where(and(eq(flowShowcases.id, id), visibleTo(session.user.email)));
    if (!row) return errors.notFound(c, "Showcase not found");

    const { document, ...card } = row;
    return ok(c, { ...summary(card), document: resolveMediaKeys(document) });
  })
  .post("/use", zValidator("json", useFlowShowcaseSchema), async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) return errors.unauthorized(c);

    const { id } = c.req.valid("json");
    const [row] = await db
      .select({ copy: flowShowcases.copy, document: flowShowcases.document })
      .from(flowShowcases)
      .where(and(eq(flowShowcases.id, id), visibleTo(session.user.email)));
    if (!row) return errors.notFound(c, "Showcase not found");

    const input = createProjectSchema.safeParse({
      name: row.copy.en.title,
      isPublic: false,
      canvasData: { ...resolveMediaKeys(row.document), revision: 0 },
    });
    if (!input.success) return errors.badRequest(c, "Invalid showcase project", input.error.issues);
    const project = await createProject(session.user.id, input.data);
    return ok(c, { projectId: project.id });
  })
  .post("/publish", requireAdmin, zValidator("json", publishFlowShowcaseSchema), async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) return errors.unauthorized(c);

    const { projectId, filmUrl, coverUrl, ...meta } = c.req.valid("json");
    const source = await snapshot(c, session.user.id, projectId);
    if (source.error) return source.error;
    const filmKey = mediaResourceKey(filmUrl);
    const coverKey = mediaResourceKey(coverUrl);
    const mediaKeys = showcaseMediaKeys(source.data.document, filmKey, coverKey);
    await assertMediaResourceKeyAccess(session.user.id, mediaKeys, { includeShowcases: false });
    const [created] = await db
      .insert(flowShowcases)
      .values({
        ...meta,
        ...source.data,
        visibility: "admin",
        createdBy: session.user.id,
        filmUrl: filmKey,
        coverUrl: coverKey,
        mediaKeys,
      })
      .returning(summaryColumns);
    return ok(c, summary(created));
  })
  .post("/update", requireAdmin, zValidator("json", updateFlowShowcaseSchema), async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) return errors.unauthorized(c);

    const { id, resnapshotProjectId, filmUrl, coverUrl, ...meta } = c.req.valid("json");
    const source = resnapshotProjectId
      ? await snapshot(c, session.user.id, resnapshotProjectId)
      : undefined;
    if (source?.error) return source.error;
    const filmKey = filmUrl && mediaResourceKey(filmUrl);
    const coverKey = coverUrl && mediaResourceKey(coverUrl);

    return db.transaction(async (tx) => {
      // Serialize media changes so concurrent edits cannot leave stale grants.
      const updates: Partial<typeof flowShowcases.$inferInsert> = {
        ...meta,
        ...source?.data,
        updatedAt: new Date(),
      };
      if (source || filmUrl || coverUrl) {
        const [current] = await tx
          .select({
            document: flowShowcases.document,
            filmUrl: flowShowcases.filmUrl,
            coverUrl: flowShowcases.coverUrl,
          })
          .from(flowShowcases)
          .where(eq(flowShowcases.id, id))
          .for("update");
        if (!current) return errors.notFound(c, "Showcase not found");
        updates.filmUrl = filmKey ?? current.filmUrl;
        updates.coverUrl = coverKey ?? current.coverUrl;
        updates.mediaKeys = showcaseMediaKeys(
          source?.data.document ?? current.document,
          updates.filmUrl,
          updates.coverUrl,
        );
        // A fresh snapshot must independently authorize every key, including retained card media.
        // A card-only edit grants access only to the supplied replacements.
        const keys = source
          ? updates.mediaKeys
          : [filmKey, coverKey].filter((key) => key !== undefined);
        await assertMediaResourceKeyAccess(session.user.id, keys, {
          includeShowcases: false,
          reader: tx,
        });
      }
      const [updated] = await tx
        .update(flowShowcases)
        .set(updates)
        .where(eq(flowShowcases.id, id))
        .returning(summaryColumns);
      if (!updated) return errors.notFound(c, "Showcase not found");
      return ok(c, summary(updated));
    });
  })
  .post("/delete", requireAdmin, zValidator("json", deleteFlowShowcaseSchema), async (c) => {
    const { id } = c.req.valid("json");
    const [deleted] = await db
      .delete(flowShowcases)
      .where(eq(flowShowcases.id, id))
      .returning({ id: flowShowcases.id });
    if (!deleted) return errors.notFound(c, "Showcase not found");
    return ok(c, deleted);
  });

export default flowShowcasesRoute;
