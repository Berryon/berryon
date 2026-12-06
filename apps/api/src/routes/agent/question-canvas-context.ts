import {
  type AgentContextInput,
  type AgentContextShape,
  agentContextSchema,
  mediaReferenceSchema,
} from "@repo/shared";
import { and, eq, isNull } from "drizzle-orm";
import { db } from "../../db";
import { projects } from "../../db/schema";
import { resolveMediaKeys } from "../../lib/media-storage-normalize";

import { resolveGenerationPlaceholders } from "./generation-placeholders";

type SavedRecord = Record<string, unknown>;

function record(value: unknown): SavedRecord {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as SavedRecord)
    : {};
}

function rounded(value: unknown) {
  return typeof value === "number" && Number.isFinite(value) ? Math.round(value) : 0;
}

export function projectSavedImage(
  shape: SavedRecord,
  id: string,
  store: SavedRecord,
): AgentContextShape {
  const props = record(shape.props);
  const meta = record(shape.meta);
  const generation = record(meta.generation);
  const assetId = typeof props.assetId === "string" ? props.assetId : undefined;
  const asset = record(assetId && Object.hasOwn(store, assetId) && store[assetId]);
  const assetProps = record(asset.props);
  const mediaType = meta.mediaType === "video" || asset.type === "video" ? "video" : "image";
  const available =
    mediaType === "image" &&
    meta.source !== "draft" &&
    meta.source !== "generating" &&
    meta.source !== "uploading";
  // Older image shapes can store the source directly. A dangling asset binding cannot confirm that source.
  const validBinding =
    !assetId || (asset.id === assetId && asset.typeName === "asset" && asset.type === "image");
  const url =
    available && validBinding
      ? [assetProps.src, props.url, props.assetUrl].find(
          (v): v is string => mediaReferenceSchema.safeParse(v).success,
        )
      : undefined;
  const name = typeof meta.name === "string" ? meta.name : assetProps.name;
  const taskId = generation.taskId ?? meta.taskId;
  return {
    id,
    type: "image",
    x: rounded(shape.x),
    y: rounded(shape.y),
    w: Math.max(0, rounded(props.w)),
    h: Math.max(0, rounded(props.h)),
    props: {
      mediaType,
      ...(assetId && { assetId }),
      ...(url && { assetUrl: url }),
      ...(typeof name === "string" && { name }),
      ...(typeof meta.source === "string" && { source: meta.source }),
      ...(typeof generation.outputIndex === "number" && { outputIndex: generation.outputIndex }),
      ...(typeof taskId === "string" && { generationTaskId: taskId }),
    },
  };
}

export function projectQuestionCanvasContext(
  canvas: unknown,
  clientContext: AgentContextInput,
): AgentContextInput {
  const snapshot = record(canvas);
  const store = record(record(snapshot.document).store);
  const entries = Object.entries(store).map(([id, value]) => [id, record(value)] as const);
  const pages = entries.filter(
    ([id, entry]) => id.startsWith("page:") && id === entry.id && entry.typeName === "page",
  );
  const savedPage = record(snapshot.session).currentPageId;
  const page =
    pages.find(([id]) => id === savedPage) ??
    pages.sort(([, a], [, b]) => {
      const left = typeof a.index === "string" ? a.index : "";
      const right = typeof b.index === "string" ? b.index : "";
      if (left === right) return 0;
      return left < right ? -1 : 1;
    })[0];
  const children = new Map<string, Array<[string, SavedRecord]>>();
  for (const [id, entry] of entries) {
    if (
      !id.startsWith("shape:") ||
      entry.typeName !== "shape" ||
      entry.id !== id ||
      typeof entry.type !== "string"
    )
      continue;
    const parent = typeof entry.parentId === "string" ? entry.parentId : (page?.[0] ?? "");
    const siblings = children.get(parent);
    if (siblings) siblings.push([id, entry]);
    else children.set(parent, [[id, entry]]);
  }
  const hints = new Map(clientContext.shapes.map((shape) => [shape.id, shape]));
  const shapes: AgentContextShape[] = [];
  const selected = new Set<string>();
  const pending = [...(children.get(page?.[0] ?? "") ?? [])];
  for (let index = 0; index < pending.length; index++) {
    const [id, entry] = pending[index];
    for (const child of children.get(id) ?? []) pending.push(child);
    const hint = hints.get(id);
    if (entry.type === "image") {
      const image = projectSavedImage(entry, id, store);
      shapes.push(image);
      if (
        hint?.type === "image" &&
        image.props?.assetUrl &&
        hint.props?.assetUrl === image.props.assetUrl
      )
        selected.add(id);
    } else if (hint && entry.type === hint.type && entry.type !== "typography") {
      shapes.push(hint);
      selected.add(id);
    }
  }
  return agentContextSchema.parse({
    ...clientContext,
    shapes,
    assets: [],
    selectedShapeIds: clientContext.selectedShapeIds.filter((id) => selected.has(id)),
  });
}

export async function loadQuestionCanvasContext(
  projectId: string,
  userId: string,
  clientContext: AgentContextInput,
  tx?: Pick<typeof db, "select">,
): Promise<{ canvasContext: AgentContextInput; revision: number } | null> {
  const query = (tx ?? db)
    .select({ canvas: projects.canvasData, revision: projects.reviewRevision })
    .from(projects)
    .where(
      and(eq(projects.id, projectId), eq(projects.userId, userId), isNull(projects.deletedAt)),
    );
  const [project] = await (tx ? query.for("share") : query);
  if (!project) return null;
  const projected = projectQuestionCanvasContext(resolveMediaKeys(project.canvas), clientContext);
  const canvasContext = await resolveGenerationPlaceholders(projected, projectId, userId, tx);
  const hints = new Map(clientContext.shapes.map((shape) => [shape.id, shape.props?.assetUrl]));
  const selected = new Set(projected.selectedShapeIds);
  for (const shape of canvasContext.shapes) {
    if (shape.props?.assetUrl && hints.get(shape.id) === shape.props.assetUrl)
      selected.add(shape.id);
  }
  return {
    canvasContext: {
      ...canvasContext,
      selectedShapeIds: clientContext.selectedShapeIds.filter((id) => selected.has(id)),
    },
    revision: project.revision,
  };
}
