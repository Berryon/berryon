import { zValidator } from "@hono/zod-validator";
import {
  type CanvasDelta,
  createProjectSchema,
  isNodeFlowDocument,
  isNodeFlowRunActive,
  type ListProjects,
  listProjectsSchema,
  NODE_FLOW_FORMAT,
  nodeFlowStoredDocumentSchema,
  projectIdSchema,
  updateProjectQuerySchema,
  updateProjectSchema,
} from "@repo/shared";
import {
  and,
  asc,
  count,
  desc,
  eq,
  getTableColumns,
  ilike,
  isNull,
  or,
  type SQL,
  sql,
} from "drizzle-orm";
import { type Context, Hono } from "hono";
import { streamSSE } from "hono/streaming";
import { db } from "../db";
import { aiImages, projectFolders, projects } from "../db/schema";
import { createProject } from "../lib/create-project";
import { hasActiveFlowTarget } from "../lib/flow-runs";
import { resolveMediaKeys, storeMediaKeys } from "../lib/media-storage-normalize";
import { mediaCdnUrl, resolveStoredMediaUrl } from "../lib/media-url";
import { getSessionOrMock } from "../lib/mock-session";
import { findProjectCanvasCovers } from "../lib/project-canvas-cover";
import {
  isCrossProcessRealtimeActive,
  publishRealtimeEvent,
  subscribeProjectEvents,
} from "../lib/realtime-bus";
import { err, errors, ok } from "../lib/response";
import { isSelfHostMode } from "../lib/self-host-mode";

const { canvasData: _canvasData, ...projectMetadataColumns } = getTableColumns(projects);

async function flowConflict(c: Context, id: string, version: number) {
  // Flow clients advance the document revision, which can differ from canvasRevision.
  const [current] = await db
    .select({
      format: sql<string | null>`${projects.canvasData}->>'format'`,
      version: sql<number | null>`${projects.canvasData}->'version'`,
      revision: sql<number | null>`${projects.canvasData}->'revision'`,
    })
    .from(projects)
    .where(and(eq(projects.id, id), isNull(projects.deletedAt)));
  if (!current) return errors.notFound(c, "Project not found");
  const reason =
    current.format !== NODE_FLOW_FORMAT
      ? "editor_mismatch"
      : version === 1 && current.version !== 1
        ? "version_mismatch"
        : "revision_mismatch";
  return err(
    c,
    409,
    "Project editor or flow revision changed; reload before saving",
    "FLOW_REVISION_CONFLICT",
    undefined,
    { reason, currentRevision: current.format === NODE_FLOW_FORMAT ? current.revision : null },
  );
}

const projectSortColumns = {
  updatedAt: projects.updatedAt,
  createdAt: projects.createdAt,
  name: projects.name,
};

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

/**
 * Applies an incremental tldraw TLRecord delta patch to an existing stored canvasData snapshot.
 * Only normalizes media keys on the tiny incoming delta records instead of scanning the full doc.
 */
function applyCanvasDeltaToSnapshot(currentCanvas: unknown, delta: CanvasDelta): unknown | null {
  if (!isPlainRecord(currentCanvas)) return null;
  const document = currentCanvas.document;
  if (!isPlainRecord(document) || !isPlainRecord(document.store)) return null;
  // Reject delta if client tldraw schema version differs from stored document.schema
  // so client falls back to an authoritative full snapshot with consistent schema + records.
  if (
    delta.schema !== undefined &&
    JSON.stringify(document.schema ?? null) !== JSON.stringify(delta.schema)
  ) {
    return null;
  }

  const nextStore: Record<string, unknown> = { ...document.store };
  if (delta.removed) {
    for (const id of delta.removed) {
      delete nextStore[id];
    }
  }
  if (delta.added) {
    for (const [id, record] of Object.entries(delta.added)) {
      nextStore[id] = storeMediaKeys(record);
    }
  }
  if (delta.updated) {
    for (const [id, record] of Object.entries(delta.updated)) {
      nextStore[id] = storeMediaKeys(record);
    }
  }

  return {
    ...currentCanvas,
    document: {
      ...document,
      store: nextStore,
    },
    ...(delta.session !== undefined ? { session: storeMediaKeys(delta.session) } : {}),
  };
}

async function listUserProjects(
  userId: string,
  { page, limit, search, sort, order, editorType, folderId }: ListProjects,
) {
  const offset = (page - 1) * limit;
  const conditions: SQL[] = [eq(projects.userId, userId), isNull(projects.deletedAt)];

  if (search) {
    const pattern = `%${search}%`;
    conditions.push(or(ilike(projects.name, pattern), ilike(projects.description, pattern))!);
  }

  if (editorType === "flow" || editorType === "canvas") {
    conditions.push(eq(projects.editorType, editorType));
  }

  // Omitted folderId lists all projects; null lists unfiled only; UUID lists direct members.
  if (folderId === null) {
    conditions.push(isNull(projects.folderId));
  } else if (folderId !== undefined) {
    conditions.push(eq(projects.folderId, folderId));
  }

  const where = and(...conditions);
  const sortColumn = projectSortColumns[sort];
  function direction(column: typeof sortColumn | typeof projects.id) {
    if (sort !== "updatedAt" || editorType) return order === "asc" ? asc(column) : desc(column);
    return order === "asc" ? sql`${column} asc nulls first` : sql`${column} desc nulls last`;
  }

  const [userProjects, [{ total }]] = await Promise.all([
    db.query.projects.findMany({
      columns: {
        id: true,
        userId: true,
        folderId: true,
        name: true,
        description: true,
        editorType: true,
        thumbnail: true,
        isPublic: true,
        createdAt: true,
        updatedAt: true,
      },
      where,
      limit,
      offset,
      // The id tiebreaker keeps offset pagination stable when the sort column ties.
      orderBy: [direction(sortColumn), direction(projects.id)],
      with: {
        images: {
          columns: {
            id: true,
            r2Key: true,
            r2Url: true,
            mediaType: true,
            width: true,
            height: true,
            coverR2Url: true,
          },
          limit: 1,
          orderBy: (images, { desc }) => [desc(images.createdAt)],
        },
      },
    }),
    db.select({ total: count() }).from(projects).where(where),
  ]);

  const canvasCovers = isSelfHostMode()
    ? await findProjectCanvasCovers(
        userProjects.filter(({ images }) => images.length === 0).map(({ id }) => id),
      )
    : null;

  return {
    projects: userProjects.map((project) => ({
      ...project,
      images:
        project.images.length === 0 && canvasCovers?.has(project.id)
          ? [canvasCovers.get(project.id)!]
          : project.images.map((image) => {
              // Resolve from the durable key so a bucket/domain move never changes stored data.
              const r2Url = image.r2Key ? mediaCdnUrl(image.r2Key) : image.r2Url;
              return {
                id: image.id,
                r2Url,
                mediaType: image.mediaType,
                width: image.width,
                height: image.height,
                coverUrl: image.coverR2Url
                  ? resolveStoredMediaUrl(image.coverR2Url)
                  : image.mediaType === "image"
                    ? r2Url
                    : null,
              };
            }),
    })),
    total,
  };
}

const projectsRoute = new Hono()
  /**
   * POST /projects/list
   * List user's project summaries with pagination.
   */
  .post("/list", zValidator("json", listProjectsSchema), async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) {
      return errors.unauthorized(c);
    }

    const input = c.req.valid("json");
    const { projects: userProjects, total } = await listUserProjects(session.user.id, input);

    return ok(c, {
      projects: userProjects,
      pagination: { page: input.page, limit: input.limit, total },
    });
  })

  /**
   * GET /projects
   * Deprecated compatibility route. Use POST /projects/list for new clients.
   */
  .get("/", zValidator("query", listProjectsSchema), async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) {
      return errors.unauthorized(c);
    }

    const input = c.req.valid("query");
    const { projects: userProjects, total } = await listUserProjects(session.user.id, input);

    return ok(c, {
      projects: userProjects,
      pagination: { page: input.page, limit: input.limit, total },
    });
  })

  /**
   * GET /projects/:id/events
   * Lightweight SSE stream pushing generation task, agent question, and review updates in <20ms.
   */
  .get("/:id/events", zValidator("param", projectIdSchema), async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) {
      return errors.unauthorized(c);
    }

    const { id } = c.req.valid("param");
    const project = await db.query.projects.findFirst({
      columns: { id: true, userId: true },
      where: and(eq(projects.id, id), isNull(projects.deletedAt)),
    });

    if (!project) {
      return errors.notFound(c, "Project not found");
    }

    if (project.userId !== session.user.id) {
      return errors.forbidden(c);
    }

    c.header("Cache-Control", "no-cache, no-transform");
    c.header("X-Accel-Buffering", "no");

    return streamSSE(c, async (stream) => {
      let closed = false;
      let resolveClose!: () => void;
      const closedPromise = new Promise<void>((resolve) => {
        resolveClose = resolve;
      });

      const unsubscribe = subscribeProjectEvents(id, (event) => {
        if (closed) return;
        void stream
          .writeSSE({
            event: event.kind,
            data: JSON.stringify(event),
          })
          .catch(() => {
            closed = true;
            resolveClose();
          });
      });

      const heartbeat = setInterval(() => {
        if (closed) return;
        void stream.write(": ping\n\n").catch(() => {
          closed = true;
          resolveClose();
        });
      }, 25_000);
      heartbeat.unref?.();

      stream.onAbort(() => {
        closed = true;
        resolveClose();
      });

      try {
        await stream.writeSSE({
          event: "connected",
          data: JSON.stringify({
            projectId: id,
            crossProcessRealtime: isCrossProcessRealtimeActive(),
          }),
        });
        await closedPromise;
      } finally {
        closed = true;
        clearInterval(heartbeat);
        unsubscribe();
      }
    });
  })

  /**
   * GET /projects/:id
   * Get project details with full canvas data and recent images.
   */
  .get(
    "/:id",
    async (c, next) => {
      const ifNoneMatch = c.req.header("if-none-match");
      if (!ifNoneMatch) return next();
      const session = await getSessionOrMock(c);
      if (!session) return next();
      const parsed = projectIdSchema.safeParse({ id: c.req.param("id") });
      if (!parsed.success) return next();
      const { id } = parsed.data;
      const [meta] = await db
        .select({
          id: projects.id,
          userId: projects.userId,
          brandKitId: projects.brandKitId,
          canvasRevision: projects.canvasRevision,
          reviewRevision: projects.reviewRevision,
          updatedAt: projects.updatedAt,
          imageCount: sql<number>`(SELECT count(*)::int FROM ${aiImages} WHERE ${aiImages.projectId} = ${id})`,
          coverCount: sql<number>`(SELECT count(${aiImages.coverR2Url})::int FROM ${aiImages} WHERE ${aiImages.projectId} = ${id})`,
          latestImageAt: sql<
            Date | string | null
          >`(SELECT max(${aiImages.createdAt}) FROM ${aiImages} WHERE ${aiImages.projectId} = ${id})`,
        })
        .from(projects)
        .where(and(eq(projects.id, id), isNull(projects.deletedAt)))
        .limit(1);
      if (!meta || meta.userId !== session.user.id) return next();
      const deliverablesEnabled = process.env.AGENT_DELIVERABLE_SKILLS_ENABLED === "true";
      const latestImageMs = meta.latestImageAt ? new Date(meta.latestImageAt).getTime() : 0;
      const weakEtag = `W/"proj:${meta.id}:${meta.brandKitId ?? ""}:${meta.canvasRevision}:${meta.reviewRevision}:${meta.updatedAt.getTime()}:${meta.imageCount}:${meta.coverCount}:${latestImageMs}:${deliverablesEnabled ? 1 : 0}"`;
      const normalized = weakEtag.replace(/^W\//, "");
      const tags = ifNoneMatch.split(",").map((tag) => tag.trim());
      if (tags.some((tag) => tag === "*" || tag.replace(/^W\//, "") === normalized)) {
        return new Response(null, {
          status: 304,
          headers: {
            "Cache-Control": "private, no-cache",
            Vary: "Cookie",
            ETag: weakEtag,
          },
        });
      }
      return next();
    },
    zValidator("param", projectIdSchema),
    async (c) => {
      const session = await getSessionOrMock(c);
      if (!session) {
        return errors.unauthorized(c);
      }

      const { id } = c.req.valid("param");

      const { project, stats } = await db.transaction(
        async (tx) => {
          const found = await tx.query.projects.findFirst({
            where: and(eq(projects.id, id), isNull(projects.deletedAt)),
            with: {
              images: {
                orderBy: (images, { desc }) => [desc(images.createdAt)],
                limit: 50,
              },
            },
          });
          if (!found) return { project: undefined, stats: undefined };
          const [imageStats] = await tx
            .select({
              imageCount: sql<number>`count(*)::int`,
              coverCount: sql<number>`count(${aiImages.coverR2Url})::int`,
              latestImageAt: sql<Date | string | null>`max(${aiImages.createdAt})`,
            })
            .from(aiImages)
            .where(eq(aiImages.projectId, id));
          return { project: found, stats: imageStats };
        },
        { isolationLevel: "repeatable read", accessMode: "read only" },
      );

      if (!project) {
        return errors.notFound(c, "Project not found");
      }

      // Owner payload includes private canvas state and generation history.
      if (project.userId !== session.user.id) {
        return errors.forbidden(c);
      }

      const deliverablesEnabled = process.env.AGENT_DELIVERABLE_SKILLS_ENABLED === "true";
      const latestImageMs = stats?.latestImageAt ? new Date(stats.latestImageAt).getTime() : 0;
      const weakEtag = `W/"proj:${project.id}:${project.brandKitId ?? ""}:${project.canvasRevision}:${project.reviewRevision}:${project.updatedAt.getTime()}:${stats?.imageCount ?? 0}:${stats?.coverCount ?? 0}:${latestImageMs}:${deliverablesEnabled ? 1 : 0}"`;

      c.header("Cache-Control", "private, no-cache");
      c.header("Vary", "Cookie");
      c.header("ETag", weakEtag);

      return ok(c, {
        ...project,
        images: project.images.map((image) => ({
          ...image,
          r2Url: image.r2Url ? resolveStoredMediaUrl(image.r2Url) : image.r2Url,
          coverR2Url: image.coverR2Url ? resolveStoredMediaUrl(image.coverR2Url) : image.coverR2Url,
        })),
        canvasData: resolveMediaKeys(project.canvasData),
        deliverablesEnabled,
        supportsCanvasDelta: true,
      });
    },
  )

  /**
   * POST /projects
   * Create a new project
   */
  .post("/", zValidator("json", createProjectSchema), async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) {
      return errors.unauthorized(c);
    }

    const newProject = await createProject(session.user.id, c.req.valid("json"));

    return ok(c, { ...newProject, canvasData: resolveMediaKeys(newProject.canvasData) }, 201);
  })

  /**
   * PATCH /projects/:id
   * Update a project (name, description, canvas data, etc.)
   */
  .patch(
    "/:id",
    zValidator("param", projectIdSchema),
    zValidator("query", updateProjectQuerySchema),
    zValidator("json", updateProjectSchema),
    async (c) => {
      const session = await getSessionOrMock(c);
      if (!session) {
        return errors.unauthorized(c);
      }

      const { id } = c.req.valid("param");
      const { canvasDelta, baseRevision, ...updates } = c.req.valid("json");
      const responseMode = c.req.valid("query").response;

      const project = await db.query.projects.findFirst({
        columns: { id: true, userId: true },
        where: and(eq(projects.id, id), isNull(projects.deletedAt)),
      });

      if (!project) {
        return errors.notFound(c, "Project not found");
      }

      if (project.userId !== session.user.id) {
        return errors.forbidden(c);
      }

      // A project may only move into a folder owned by the same user.
      if (updates.folderId !== undefined && updates.folderId !== null) {
        const [folder] = await db
          .select({ id: projectFolders.id })
          .from(projectFolders)
          .where(
            and(
              eq(projectFolders.id, updates.folderId),
              eq(projectFolders.userId, session.user.id),
            ),
          );
        if (!folder) {
          return errors.notFound(c, "Folder not found");
        }
      }

      // Fast path: incremental canvas delta patch (avoids uploading & re-normalizing multi-MB docs)
      if (canvasDelta !== undefined) {
        const deltaResult = await db.transaction(async (tx) => {
          const [locked] = await tx
            .select({
              id: projects.id,
              canvasRevision: projects.canvasRevision,
              canvasData: projects.canvasData,
            })
            .from(projects)
            .where(and(eq(projects.id, id), isNull(projects.deletedAt)))
            .for("update");

          if (!locked || isNodeFlowDocument(locked.canvasData)) {
            return { kind: "editor_conflict" as const };
          }
          if (locked.canvasRevision !== canvasDelta.baseRevision) {
            return {
              kind: "revision_mismatch" as const,
              currentRevision: locked.canvasRevision,
            };
          }

          const patchedCanvas = applyCanvasDeltaToSnapshot(locked.canvasData, canvasDelta);
          if (!patchedCanvas) {
            return {
              kind: "schema_mismatch" as const,
              currentRevision: locked.canvasRevision,
            };
          }

          const updateQuery = tx
            .update(projects)
            .set({
              ...updates,
              canvasData: patchedCanvas,
              updatedAt: new Date(),
              canvasRevision: sql`${projects.canvasRevision} + 1`,
              reviewRevision: sql`${projects.reviewRevision} + 1`,
            })
            .where(
              and(
                eq(projects.id, id),
                isNull(projects.deletedAt),
                eq(projects.editorType, "canvas"),
                eq(projects.canvasRevision, canvasDelta.baseRevision),
              ),
            );
          const [updated] =
            responseMode === "metadata"
              ? await updateQuery.returning(projectMetadataColumns)
              : await updateQuery.returning();

          if (!updated) {
            return { kind: "editor_conflict" as const };
          }
          return { kind: "ok" as const, project: updated };
        });

        if (deltaResult.kind === "schema_mismatch") {
          return err(
            c,
            409,
            "Canvas schema changed; resend full snapshot with baseRevision",
            "CANVAS_DELTA_SCHEMA_MISMATCH",
            undefined,
            { currentRevision: deltaResult.currentRevision },
          );
        }
        if (deltaResult.kind === "revision_mismatch") {
          return err(
            c,
            409,
            "Canvas revision changed on another session; reload before saving",
            "CANVAS_DELTA_REVISION_MISMATCH",
            undefined,
            { currentRevision: deltaResult.currentRevision },
          );
        }
        if (deltaResult.kind === "editor_conflict") {
          return errors.conflict(
            c,
            "Project editor or flow revision changed; reload before saving",
          );
        }

        publishRealtimeEvent({
          kind: "project_review",
          projectId: id,
          revision: deltaResult.project.reviewRevision,
        });

        return ok(c, {
          ...deltaResult.project,
          ...("canvasData" in deltaResult.project
            ? { canvasData: resolveMediaKeys(deltaResult.project.canvasData) }
            : {}),
        });
      }

      let canvasCondition: SQL | undefined;
      let flowVersion: number | undefined;
      let activeTargets: string[] = [];
      if (updates.canvasData !== undefined) {
        if (isNodeFlowDocument(updates.canvasData)) {
          const parsed = nodeFlowStoredDocumentSchema.safeParse(updates.canvasData);
          if (!parsed.success) {
            return errors.badRequest(c, "Invalid flow document", parsed.error.issues);
          }
          const document = parsed.data;
          const runs =
            document.version === 1 ? [document.variants.run, document.video.run] : document.runs;
          if (runs.some((run) => run && run.request.input.projectId !== id)) {
            return errors.badRequest(c, "Flow generation requests must belong to this project");
          }
          flowVersion = document.version;
          if (document.version === 2)
            activeTargets = document.runs.filter(isNodeFlowRunActive).map((r) => r.nodeId);
          if (document.revision === 0) return flowConflict(c, id, flowVersion);
          updates.canvasData = document;
          canvasCondition = and(
            eq(projects.editorType, "flow"),
            document.version === 1
              ? sql`${projects.canvasData}->>'version' = '1'`
              : sql`${projects.canvasData}->>'version' in ('1', '2')`,
            sql`${projects.canvasData}->>'revision' = ${String(document.revision - 1)}`,
          );
        } else {
          canvasCondition =
            baseRevision !== undefined
              ? and(eq(projects.editorType, "canvas"), eq(projects.canvasRevision, baseRevision))
              : eq(projects.editorType, "canvas");
        }
      }

      if (updates.canvasData !== undefined) {
        updates.canvasData = storeMediaKeys(updates.canvasData);
      }

      const write = async (executor: Pick<typeof db, "update">) => {
        const update = executor
          .update(projects)
          .set({
            ...updates,
            ...(updates.canvasData !== undefined
              ? {
                  editorType: flowVersion !== undefined ? "flow" : "canvas",
                  canvasRevision: sql`${projects.canvasRevision} + 1`,
                }
              : {}),
            updatedAt: new Date(),
            reviewRevision: sql`${projects.reviewRevision} + 1`,
          })
          .where(and(eq(projects.id, id), isNull(projects.deletedAt), canvasCondition));
        return responseMode === "metadata"
          ? await update.returning(projectMetadataColumns)
          : await update.returning();
      };
      const [updatedProject] = activeTargets.length
        ? await db.transaction(async (tx) => {
            await tx
              .select({ id: projects.id })
              .from(projects)
              .where(eq(projects.id, id))
              .for("update");
            if (await hasActiveFlowTarget(tx, id, activeTargets)) return [];
            return write(tx);
          })
        : await write(db);
      if (!updatedProject) {
        if (flowVersion !== undefined) return flowConflict(c, id, flowVersion);
        if (baseRevision !== undefined && updates.canvasData !== undefined) {
          const current = await db.query.projects.findFirst({
            columns: { canvasRevision: true },
            where: and(eq(projects.id, id), isNull(projects.deletedAt)),
          });
          return err(
            c,
            409,
            "Canvas revision changed on another session; reload before saving",
            "CANVAS_REVISION_CONFLICT",
            undefined,
            { currentRevision: current?.canvasRevision },
          );
        }
        return errors.conflict(c, "Project editor or flow revision changed; reload before saving");
      }

      if (updates.canvasData !== undefined) {
        publishRealtimeEvent({
          kind: "project_review",
          projectId: id,
          revision: updatedProject.reviewRevision,
        });
      }

      return ok(c, {
        ...updatedProject,
        ...("canvasData" in updatedProject
          ? { canvasData: resolveMediaKeys(updatedProject.canvasData) }
          : {}),
      });
    },
  )

  /**
   * DELETE /projects/:id
   * Soft delete a project
   */
  .delete("/:id", zValidator("param", projectIdSchema), async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) {
      return errors.unauthorized(c);
    }

    const { id } = c.req.valid("param");

    const project = await db.query.projects.findFirst({
      columns: { id: true, userId: true },
      where: and(eq(projects.id, id), isNull(projects.deletedAt)),
    });

    if (!project) {
      return errors.notFound(c, "Project not found");
    }

    if (project.userId !== session.user.id) {
      return errors.forbidden(c);
    }

    // Soft delete
    await db.update(projects).set({ deletedAt: new Date() }).where(eq(projects.id, id));

    return ok(c, { message: "Project deleted successfully" });
  });

export default projectsRoute;
