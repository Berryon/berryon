import { createHash } from "node:crypto";
import { convertInpaintMask, prepareImage } from "@repo/media-processor/image-processing";
import { MAX_UPLOAD_SIZE } from "@repo/shared";
import { resolveImageToBuffer } from "./image-buffer";
import { uploadToR2 } from "./r2";

async function persistPreparedImage(buffer: Buffer, taskId: string, mimeType: string) {
  if (buffer.length > MAX_UPLOAD_SIZE) throw new Error("Prepared reference image exceeds 20MB");
  const digest = createHash("sha256").update(buffer).digest("hex");
  const result = await uploadToR2({
    key: `generation-prepared/${taskId}/legacy/${digest}.${mimeType.split("/")[1]}`,
    data: buffer,
    contentType: mimeType,
  });
  return result.url;
}

// Legacy canary tasks still execute here; Workflow uses media-processor.
export async function prepareInpaintInputs(imageData: string, maskData: string, taskId: string) {
  const [image, mask] = await Promise.all([
    resolveImageToBuffer(imageData),
    resolveImageToBuffer(maskData),
  ]);
  const source = await prepareImage(image);
  const convertedMask = await convertInpaintMask(mask, source.info);
  return {
    imageData: source.data.equals(image)
      ? imageData
      : await persistPreparedImage(source.data, taskId, source.mimeType),
    maskData: await persistPreparedImage(convertedMask.data, taskId, "image/png"),
  };
}
