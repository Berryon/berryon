import { isMediaKey } from "@repo/shared";
import { inArray, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "../db";
import { projects } from "../db/schema";
import { appLogger } from "./logger";
import { mediaCdnUrl, resolveStoredMediaUrl } from "./media-url";

const mediaType = z.enum(["image", "video"]);
const size = z.number().positive().nullish().catch(null);
const flowNodeSchema = z.object({
  type: mediaType,
  media: z.object({ id: z.string(), url: z.string().min(1), width: size, height: size }),
});
const canvasAssetSchema = z.object({
  id: z.string(),
  type: mediaType,
  props: z.object({ src: z.string().min(1), w: size, h: size }),
});

export interface ProjectCanvasCover {
  id: string;
  r2Url: string;
  mediaType: "image" | "video";
  width: number;
  height: number;
  coverUrl: string | null;
}

export function readCanvasCover(node: unknown, asset: unknown): ProjectCanvasCover | null {
  const flow = flowNodeSchema.safeParse(node).data;
  const canvas = canvasAssetSchema.safeParse(asset).data;
  const source = flow
    ? { ...flow.media, type: flow.type }
    : canvas && {
        id: canvas.id,
        type: canvas.type,
        url: canvas.props.src,
        width: canvas.props.w,
        height: canvas.props.h,
      };
  if (!source || /^(?:data|blob):/i.test(source.url)) return null;
  const r2Url = isMediaKey(source.url)
    ? mediaCdnUrl(source.url)
    : resolveStoredMediaUrl(source.url);
  return {
    id: source.id,
    r2Url,
    mediaType: source.type,
    width: source.width ?? 0,
    height: source.height ?? 0,
    coverUrl: source.type === "image" ? r2Url : null,
  };
}

export async function findProjectCanvasCovers(
  projectIds: readonly string[],
): Promise<Map<string, ProjectCanvasCover>> {
  const covers = new Map<string, ProjectCanvasCover>();
  if (projectIds.length === 0) return covers;
  try {
    const rows = await db
      .select({
        id: projects.id,
        node: sql<unknown>`jsonb_path_query_first(${projects.canvasData}::jsonb, '$.nodes[*] ? ((@.type == "image" || @.type == "video") && @.media.url != "" && !(@.media.url starts with "data:") && !(@.media.url starts with "blob:"))')`,
        asset: sql<unknown>`jsonb_path_query_first(${projects.canvasData}::jsonb, '$.document.store.* ? (@.typeName == "asset" && (@.type == "image" || @.type == "video") && @.props.src != "" && !(@.props.src starts with "data:") && !(@.props.src starts with "blob:"))')`,
      })
      .from(projects)
      .where(inArray(projects.id, [...projectIds]));
    for (const { id, node, asset } of rows) {
      const cover = readCanvasCover(node, asset);
      if (cover) covers.set(id, cover);
    }
  } catch (error) {
    appLogger.warn({ err: error }, "failed to read project covers from canvas data");
  }
  return covers;
}
