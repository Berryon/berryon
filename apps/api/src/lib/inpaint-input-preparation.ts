import { createHash } from "node:crypto";
import { convertInpaintMask, normalizeImageToPng } from "@repo/media-processor/image-processing";
import { resolveImageToBuffer } from "./image-buffer";
import { uploadToR2 } from "./r2";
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
    const digest = createHash("sha256").update(buffer).digest("hex");
    const result = await uploadToR2({
      key: `generation-prepared/${taskId}/legacy/${digest}.png`,
      data: buffer,
      contentType: "image/png",
    });
    outputs.push(result.url);
  }
  return { imageData: outputs[0]!, maskData: outputs[1]! };
}
