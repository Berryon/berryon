import type { JSONContent } from "@tiptap/core";
import type { Editor, TLShapeId } from "tldraw";
import { i18n } from "@/i18n";
import { isSketchBoard, renderSketchBoard } from "@/lib/sketch-board";
import {
  type SerializedComposerDocument,
  serializeComposerDocument,
} from "./chat-composer-document";
import { uploadReferenceImageFile } from "./reference-image-upload";

export function getSketchReferenceShapeId(id: string): TLShapeId | null {
  return id.startsWith("sketch-shape:") ? (id.slice(7) as TLShapeId) : null;
}

export async function resolveSketchComposerReferences(
  editor: Editor,
  projectId: string,
  snapshot: SerializedComposerDocument,
  deps = { render: renderSketchBoard, upload: uploadReferenceImageFile },
): Promise<SerializedComposerDocument> {
  const urls = new Map<string, string>();
  for (const reference of snapshot.references) {
    const shapeId = getSketchReferenceShapeId(reference.id);
    if (!shapeId || urls.has(reference.id)) continue;
    const board = editor.getShape(shapeId);
    if (!isSketchBoard(board)) throw new Error(i18n.t("canvas:sketchBoard.failed"));
    const file = await deps.render(editor, board);
    const uploaded = await deps.upload({ projectId, file });
    urls.set(reference.id, uploaded.r2Url);
  }
  if (!urls.size) return snapshot;
  const json = structuredClone(snapshot.editorJson);
  const update = (node: JSONContent) => {
    const url = node.type === "composerReference" && urls.get(node.attrs?.id);
    if (url) node.attrs = { ...node.attrs, url, uploadedUrl: url, uploadState: "ready" };
    node.content?.forEach(update);
  };
  update(json);
  return serializeComposerDocument(json);
}
