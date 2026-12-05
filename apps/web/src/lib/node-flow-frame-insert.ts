import { quietApi, unwrap } from "@/lib/api";
import { captureNodeFlowVideoFrame, createNodeFlowFrameFileName } from "./node-flow-frame";

export interface NodeFlowFrameEditor {
  addNode: (
    type: "image",
    position?: { x: number; y: number },
    sourceIds?: string[],
    media?: { id: string; url: string; width?: number; height?: number },
    title?: string,
  ) => { id: string } | undefined;
  viewportCenter: (type?: "image") => { x: number; y: number };
}

export interface NodeFlowFrameInsertDeps {
  capture?: typeof captureNodeFlowVideoFrame;
  presign?: (input: {
    filename: string;
    contentType: "image/png";
    fileSize: number;
  }) => Promise<{ key: string; uploadUrl: string }>;
  upload?: (url: string, blob: Blob) => Promise<Response>;
  confirm?: (input: {
    key: string;
    filename: string;
    contentType: "image/png";
    fileSize: number;
    width: number;
    height: number;
  }) => Promise<{ id: string; r2Url: string | null }>;
}

const FRAME_CONTENT_TYPE = "image/png" as const;

/**
 * Captures the current video frame, uploads it through the existing asset pipeline and inserts the
 * committed PNG as a new image node connected to the source video (matrix VI15).
 *
 * The function is UI-free: it does not toast, write the document by itself or open dialogs.
 * `editor.addNode` performs the canvas mutation (and therefore the save request) and receives the
 * uploaded asset as the node media. Errors are thrown for the caller to surface.
 *
 * Returns null (without touching any dependency) when the source node cannot provide a video media
 * URL, `{ assetId, nodeId }` on success, and throws on capture/upload/confirm/insert failure.
 */
export async function insertNodeFlowCapturedFrame(
  editor: NodeFlowFrameEditor,
  node: { id: string; type: string; media: { url: string } | null; title?: string },
  time: number,
  deps: NodeFlowFrameInsertDeps = {},
): Promise<{ assetId: string; nodeId: string } | null> {
  if (node?.type !== "video" || !node.media?.url) return null;

  const capture = deps.capture ?? captureNodeFlowVideoFrame;
  const presign = deps.presign ?? presignFrame;
  const upload = deps.upload ?? uploadFrame;
  const confirm = deps.confirm ?? confirmFrame;

  const frame = await capture(node.media.url, time);
  const filename = createNodeFlowFrameFileName(frame.time);
  const presignData = await presign({
    filename,
    contentType: FRAME_CONTENT_TYPE,
    fileSize: frame.blob.size,
  });
  const uploadResponse = await upload(presignData.uploadUrl, frame.blob);
  if (!uploadResponse.ok) throw new Error("Frame upload failed");
  const asset = await confirm({
    key: presignData.key,
    filename,
    contentType: FRAME_CONTENT_TYPE,
    fileSize: frame.blob.size,
    width: frame.width,
    height: frame.height,
  });
  if (!asset.id || !asset.r2Url) throw new Error("Frame confirm failed");

  const position = editor.viewportCenter("image");
  const title = node.title ? `${node.title} · 截帧` : undefined;
  const inserted = editor.addNode(
    "image",
    position,
    [node.id],
    { id: asset.id, url: asset.r2Url, width: frame.width, height: frame.height },
    title,
  );
  if (!inserted) throw new Error("Frame insert failed");
  return { assetId: asset.id, nodeId: inserted.id };
}

async function presignFrame(input: {
  filename: string;
  contentType: "image/png";
  fileSize: number;
}): Promise<{ key: string; uploadUrl: string }> {
  const data = await unwrap(quietApi.api.assets.presign.$post({ json: input }));
  return { key: data.key, uploadUrl: data.uploadUrl };
}

async function uploadFrame(url: string, blob: Blob): Promise<Response> {
  return fetch(url, {
    method: "PUT",
    body: blob,
    headers: { "Content-Type": FRAME_CONTENT_TYPE },
  });
}

async function confirmFrame(input: {
  key: string;
  filename: string;
  contentType: "image/png";
  fileSize: number;
  width: number;
  height: number;
}): Promise<{ id: string; r2Url: string | null }> {
  const data = await unwrap(quietApi.api.assets.presign.confirm.$post({ json: input }));
  return { id: data.id, r2Url: data.r2Url ?? null };
}
