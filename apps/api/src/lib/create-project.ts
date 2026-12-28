import { type CreateProject, isNodeFlowDocument } from "@repo/shared";
import { db } from "../db";
import { projects } from "../db/schema";
import { storeMediaKeys } from "./media-storage-normalize";

/** Both the project route and showcase clones supply validated createProjectSchema data. */
export async function createProject(
  userId: string,
  data: CreateProject,
  writer: Pick<typeof db, "insert"> = db,
) {
  const [project] = await writer
    .insert(projects)
    .values({
      ...data,
      userId,
      canvasData: storeMediaKeys(data.canvasData),
      editorType: isNodeFlowDocument(data.canvasData) ? "flow" : "canvas",
      defaultChatComposerMode: data.defaultChatComposerMode ?? "agent",
    })
    .returning();
  return project;
}
