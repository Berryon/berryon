import type { FlowAgentNodeSnapshot } from "@repo/shared";
import sharp from "sharp";
import { resolveAgentImageDataUrl } from "../../lib/agent-image-resolver";
import { renderVideoStoryboard } from "../../lib/internal-media/video-storyboard";
import { assertMediaResourceAccess, mediaResourceKey } from "../../lib/media-resource-access";
import { readR2Bytes } from "../../lib/r2";

const MAX_VIDEO_BYTES = 100 * 1024 * 1024;
const VIEW_EDGE = 1024;

export async function renderFlowMedia(
  userId: string,
  node: FlowAgentNodeSnapshot,
  signal?: AbortSignal,
): Promise<Buffer> {
  const url = node.mediaUrl;
  if (!url) throw new Error("Node has no media");
  if (node.type === "video") {
    await assertMediaResourceAccess(userId, [url]);
    const bytes = await readR2Bytes(mediaResourceKey(url), MAX_VIDEO_BYTES, signal);
    return renderVideoStoryboard(bytes, signal);
  }
  const dataUrl = await resolveAgentImageDataUrl(userId, url, signal);
  return sharp(Buffer.from(dataUrl.slice(dataUrl.indexOf(",") + 1), "base64"))
    .resize(VIEW_EDGE, VIEW_EDGE, { fit: "inside", withoutEnlargement: true })
    .flatten({ background: "#fff" })
    .jpeg({ quality: 82 })
    .toBuffer();
}
