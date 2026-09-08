import { createHash } from "node:crypto";
import { convertInpaintMask, normalizeImageToPng } from "@repo/media-processor/image-processing";
import { MAX_UPLOAD_SIZE } from "@repo/shared";
import { resolveImageToBuffer } from "./image-buffer";
import { uploadToR2 } from "./r2";

async function persistPreparedImage(buffer: Buffer, taskId: string) {
  if (buffer.length > MAX_UPLOAD_SIZE) throw new Error("Prepared reference image exceeds 20MB");
  const digest = createHash("sha256").update(buffer).digest("hex");
  const result = await uploadToR2({
    key: `generation-prepared/${taskId}/legacy/${digest}.png`,
    data: buffer,
    contentType: "image/png",
  });
  return result.url;
}

export async function prepareReferenceImages(references: readonly string[], taskId: string) {
  const prepared: string[] = [];
  for (const reference of references) {
    const source = await normalizeImageToPng(await resolveImageToBuffer(reference));
    prepared.push(await persistPreparedImage(source.data, taskId));
  }
  return prepared;
}

// Legacy canary tasks still execute here; Workflow uses media-processor.
export async function prepareInpaintInputs(imageData: string, maskData: string, taskId: string) {
  const [image, mask] = await Promise.all([
    resolveImageToBuffer(imageData),
    resolveImageToBuffer(maskData),
  ]);
  const source = await normalizeImageToPng(image);
  const convertedMask = await convertInpaintMask(mask, source.info);
  const outputs = [];
  for (const buffer of [source.data, convertedMask.data]) {
    outputs.push(await persistPreparedImage(buffer, taskId));
  }
  return { imageData: outputs[0]!, maskData: outputs[1]! };
}
