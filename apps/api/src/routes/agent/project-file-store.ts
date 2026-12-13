import { mediaKeyFromUrl } from "@repo/shared";
import { and, desc, eq, inArray, isNotNull, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "../../db";
import {
  aiImages,
  assets,
  brandKits,
  mediaUploads,
  projectAgentFiles,
  projectAgentMemories,
  projects,
  generationTasks as tasks,
} from "../../db/schema";
import { resolveMediaKeys } from "../../lib/media-storage-normalize";
import { withTaskChargeReceipts } from "../../lib/task-charge-receipt";
import { loadConversationImageRevisions } from "./conversation-image-revisions";
import { resolveGenerationPlaceholders } from "./generation-placeholders";
import {
  type FileTask,
  fileText,
  renderBrand,
  renderMemory,
  renderShape,
  renderTask,
  savedFileShapes,
  taskInputUrls,
  taskSummary,
} from "./project-file-format";
import {
  type FileTool,
  fileName,
  type ProjectFileView,
  projectFileSchemas,
  queryProjectFiles,
} from "./project-files";
import { availableImageReferences } from "./prompt-messages";
import type { AgentToolHandler, EmitActionContext } from "./tool-execution";

type Reader = Pick<typeof db, "select">;
export async function openProjectFileView(
  reader: Reader,
  ctx: Pick<
    EmitActionContext,
    "projectId" | "userId" | "canvasContext" | "referenceCatalog" | "imagePins"
  >,
): Promise<ProjectFileView | null> {
  const { projectId, userId } = ctx;
  const owner = and(
    eq(projects.id, projectId),
    eq(projects.userId, userId),
    isNull(projects.deletedAt),
  );
  const [project] = await reader
    .select({ revision: projects.canvasRevision, kitId: projects.brandKitId })
    .from(projects)
    .where(owner);
  if (!project) return null;
  const taskScope = and(
    eq(tasks.projectId, projectId),
    eq(tasks.userId, userId),
    isNull(tasks.deletedAt),
  );
  async function loadTasks(offset: number, limit: number, ids?: string[]) {
    if (ids && !ids.length) return [];
    const rows = await reader
      .select({
        id: tasks.id,
        type: tasks.type,
        createdAt: tasks.createdAt,
        finishedAt: tasks.finishedAt,
        status: tasks.status,
        errorCode: tasks.errorCode,
        requestPayload: tasks.requestPayload,
        results: tasks.results,
        legacyResultCount:
          sql<number>`greatest(cardinality(${tasks.resultUrls}), cardinality(${tasks.resultImageIds}), case when coalesce(${tasks.resultImageId},${tasks.resultVideoId}) is null then 0 else 1 end)`.mapWith(
            Number,
          ),
        reservedMicroUsd: tasks.reservedMicroUsd,
        chargedMicroUsd: tasks.chargedMicroUsd,
        reservationStatus: tasks.reservationStatus,
      })
      .from(tasks)
      .where(and(taskScope, ids && inArray(tasks.id, ids)))
      .orderBy(desc(tasks.createdAt), desc(tasks.id))
      .limit(limit)
      .offset(offset);
    return withTaskChargeReceipts(rows);
  }
  async function loadCanvas() {
    const [row] = await reader
      .select({ document: projects.canvasData })
      .from(projects)
      .where(owner);
    const canvas = await resolveGenerationPlaceholders(
      {
        shapes: savedFileShapes(resolveMediaKeys(row.document)),
        selectedShapeIds: ctx.canvasContext?.selectedShapeIds ?? [],
        viewportBounds: { x: 0, y: 0, w: 1, h: 1 },
      },
      projectId,
      userId,
      reader,
    );
    const byUrl = new Map<string, string>();
    const key = (url: string) => mediaKeyFromUrl(url) ?? url;
    const revisions = await loadConversationImageRevisions(projectId, userId, canvas, reader);
    const lineage = new Map(revisions.map((r) => [key(r.url), r]));
    for (const ref of [...revisions, ...(ctx.referenceCatalog ?? [])])
      byUrl.set(key(ref.url), ref.id);
    for (const shape of canvas.shapes) {
      const url = shape.props?.assetUrl;
      if (typeof url === "string") byUrl.set(key(url), shape.id);
    }
    return {
      shapes: canvas.shapes,
      selected: new Set(canvas.selectedShapeIds),
      lineage,
      references: byUrl,
      reference: (url: string) => byUrl.get(key(url)),
      key,
    };
  }
  let canvasPromise: ReturnType<typeof loadCanvas> | undefined;
  const canvas = () => (canvasPromise ??= loadCanvas());
  async function resolveTaskInputs(
    rows: FileTask[],
    state: Awaited<ReturnType<typeof loadCanvas>>,
  ) {
    const missing = [
      ...new Set(
        rows
          .flatMap((row) => taskInputUrls(row.requestPayload))
          .filter((url) => !state.reference(url))
          .map(mediaKeyFromUrl)
          .filter((key): key is string => key !== null),
      ),
    ];
    if (!missing.length) return;
    const images = await reader
      .select({ key: aiImages.r2Key, id: aiImages.id, source: aiImages.source })
      .from(aiImages)
      .where(
        and(
          eq(aiImages.projectId, projectId),
          eq(aiImages.userId, userId),
          inArray(aiImages.r2Key, missing),
        ),
      );
    for (const image of images)
      state.references.set(
        image.key,
        image.source === "upload" ? `project-upload:${image.id}` : image.id,
      );
    const remaining = missing.filter((key) => !state.references.has(key));
    if (remaining.length) {
      const uploads = await reader
        .select({ key: mediaUploads.r2Key, id: mediaUploads.id })
        .from(mediaUploads)
        .where(
          and(
            eq(mediaUploads.projectId, projectId),
            eq(mediaUploads.userId, userId),
            isNotNull(mediaUploads.confirmedAt),
            inArray(mediaUploads.r2Key, remaining),
          ),
        );
      for (const upload of uploads) state.references.set(upload.key, upload.id);
    }
  }
  return {
    revision: project.revision,
    generatedAt: new Date().toISOString(),
    async entries(area, offset, limit, details, name) {
      if (area === "references") {
        const rows = await reader
          .select({ card: projectAgentFiles.content, revision: projectAgentFiles.revision })
          .from(projectAgentFiles)
          .where(
            and(
              eq(projectAgentFiles.projectId, projectId),
              eq(projectAgentFiles.kind, "reference_card"),
              name ? eq(projectAgentFiles.path, `/references/${fileName(name)}.md`) : undefined,
            ),
          )
          .orderBy(projectAgentFiles.path)
          .limit(limit)
          .offset(offset);
        return rows.map(({ card, revision }) => ({
          name: card.referenceId,
          summary: fileText(card.what),
          content: details
            ? [
                `Reference: ${card.referenceId}`,
                `Revision: ${revision}`,
                `What: ${fileText(card.what)}`,
                `Role: ${card.role}`,
                `Use: ${fileText(card.use)}`,
                ...(card.avoid ? [`Avoid: ${fileText(card.avoid)}`] : []),
                `Source: ${card.source}`,
              ].join("\n")
            : "",
        }));
      }
      if (area === "brand" || area === "memory") {
        if (offset) return [];
        let content = "";
        if (details && area === "brand") {
          const [kit] = project.kitId
            ? await reader
                .select({ name: brandKits.name, content: brandKits.content })
                .from(brandKits)
                .where(and(eq(brandKits.id, project.kitId), eq(brandKits.userId, userId)))
            : [];
          content = renderBrand(kit);
        } else if (details) {
          const [memory] = await reader
            .select({ content: projectAgentMemories.content })
            .from(projectAgentMemories)
            .where(eq(projectAgentMemories.projectId, projectId));
          content = renderMemory(memory?.content);
        }
        return [{ name: area === "brand" ? "kit" : "project", summary: "", content }];
      }
      if (area === "tasks") {
        if (!details) {
          const rows = await reader
            .select({
              id: tasks.id,
              createdAt: tasks.createdAt,
              finishedAt: tasks.finishedAt,
              status: tasks.status,
              type: tasks.type,
              operation: sql<string | null>`${tasks.requestPayload} ->> 'operation'`,
            })
            .from(tasks)
            .where(taskScope)
            .orderBy(desc(tasks.createdAt), desc(tasks.id))
            .limit(limit)
            .offset(offset);
          return rows.map((row) => ({
            name: row.id,
            summary: taskSummary(row, row.operation),
            content: "",
          }));
        }
        const rows = await loadTasks(offset, limit, name ? [name] : undefined);
        if (!rows.length) return [];
        const state = await canvas();
        await resolveTaskInputs(rows, state);
        const reference = state.reference;
        return rows.map((row) => {
          const task = renderTask(row, reference);
          return { name: row.id, summary: task.summary, content: task.lines.join("\n") };
        });
      }
      const state = await canvas();
      // Expose the full reference catalog through the same paged reads as other canvas files.
      const catalogOffset = state.shapes.length;
      const includeCatalog =
        name === "references" ||
        (!name && offset <= catalogOffset && offset + limit > catalogOffset);
      const catalogEntry = includeCatalog
        ? [
            {
              name: "references",
              summary: "Image reference catalog with upload dates and revision lineage",
              content: details
                ? availableImageReferences(ctx)
                    .map((ref) =>
                      JSON.stringify({
                        id: fileText(ref.id),
                        label: fileText(ref.label),
                        source: ref.source,
                        uploadedAt: ref.uploadedAt,
                        revision: ref.revision,
                      }),
                    )
                    .join("\n")
                : "",
            },
          ]
        : [];
      if (name === "references") return catalogEntry;
      const shapes = name
        ? state.shapes.filter((s) => s.id === name)
        : state.shapes.slice(offset, offset + limit);
      const items = shapes.map((shape) => {
        const url = shape.props?.assetUrl;
        const key = typeof url === "string" ? state.key(url) : "";
        const lineage = state.lineage.get(key);
        const taskId = lineage?.id.split(":")[1] ?? shape.props?.generationTaskId;
        return { shape, key, lineage, taskId: z.guid().safeParse(taskId).data };
      });
      const ids = items.flatMap((i) => (i.taskId ? [i.taskId] : []));
      const rows = details ? await loadTasks(0, ids.length, ids) : [];
      await resolveTaskInputs(rows, state);
      const byId = new Map(rows.map((row) => [row.id, row]));
      const keys = items.map((item) => item.key).filter(Boolean);
      const hashes =
        details && keys.length
          ? await reader
              .select({ key: assets.r2Key, hash: assets.contentHash })
              .from(assets)
              .where(and(eq(assets.userId, userId), inArray(assets.r2Key, keys)))
          : [];
      const byKey = new Map(hashes.map((a) => [a.key, a.hash]));
      for (const pin of ctx.imagePins?.pins ?? [])
        if (pin.source) byKey.set(pin.source.resourceKey, pin.source.contentHash);
      const entries = items.map(({ shape, key, lineage, taskId }) => {
        const summary = renderShape(
          shape,
          state.selected.has(shape.id),
          lineage?.revision,
          lineage?.intent,
        );
        const p = shape.props ?? {};
        const row = taskId && byId.get(taskId);
        const content = details
          ? [
              summary,
              `pixels: ${typeof p.originalWidth === "number" && typeof p.originalHeight === "number" ? `${p.originalWidth}x${p.originalHeight}` : "unknown"}`,
              `content hash: ${fileText(byKey.get(key)) || "unknown"}`,
              fileText(p.title),
              fileText(p.content),
              ...(row
                ? renderTask(row, state.reference).lines
                : ["generating task: unknown", fileText(p.prompt)]),
            ]
              .filter(Boolean)
              .join("\n")
          : "";
        return { name: shape.id, summary, content };
      });
      return [...entries, ...catalogEntry];
    },
  };
}

export const handleProjectFile: AgentToolHandler = async (tool, _stream, ctx) => {
  const name = tool.name as FileTool;
  const input = projectFileSchemas[name].parse(tool.input);
  try {
    const result = await db.transaction(
      async (tx) => {
        const view = await openProjectFileView(tx, ctx);
        if (!view) throw new Error("Project unavailable");
        return queryProjectFiles(view, name, input);
      },
      { isolationLevel: "repeatable read", accessMode: "read only" },
    );
    ctx.toolResultTexts.push({ toolCallId: tool.toolUseId, text: JSON.stringify(result) });
    return { status: "success" };
  } catch {
    const error = "Project file unavailable. Use fs_list to find an accessible path.";
    ctx.toolResultTexts.push({ toolCallId: tool.toolUseId, text: error });
    return { status: "error", error };
  }
};
