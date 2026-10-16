import { prepareImage } from "@repo/media-processor/image-processing";
import { MAX_UPLOAD_SIZE } from "@repo/shared";
import { resolveImageToBuffer } from "./image-buffer";
import { assertMediaResourceAccess } from "./media-resource-access";

export async function resolveAgentImageDataUrl(
  userId: string,
  url: string,
  signal?: AbortSignal,
): Promise<string> {
  signal?.throwIfAborted();
  await assertMediaResourceAccess(userId, [url]);
  signal?.throwIfAborted();
  const bytes = await resolveImageToBuffer(url);
  signal?.throwIfAborted();
  const image = await prepareImage(bytes);
  signal?.throwIfAborted();
  if (image.data.length > MAX_UPLOAD_SIZE) throw new Error("Prepared image exceeds size limit");
  return `data:${image.mimeType};base64,${image.data.toString("base64")}`;
}
