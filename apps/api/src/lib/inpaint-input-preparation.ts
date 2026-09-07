import { createHash } from "node:crypto";
import sharp from "sharp";
import { resolveImageToBuffer } from "./image-buffer";
import { uploadToR2 } from "./r2";
// Legacy canary tasks still execute here; Workflow uses media-processor.
export async function prepareInpaintInputs(imageData: string, maskData: string, taskId: string) {
  const [image, mask] = await Promise.all([
    resolveImageToBuffer(imageData),
    resolveImageToBuffer(maskData),
  ]);
  const source = await sharp(image, { limitInputPixels: 100_000_000 })
    .rotate()
    .png()
    .toBuffer({ resolveWithObject: true });
  const maskImage = sharp(mask, { limitInputPixels: 100_000_000 });
  const dimensions = await maskImage.metadata();
  if (dimensions.width !== source.info.width || dimensions.height !== source.info.height) {
    throw new Error("Inpaint mask dimensions must match the original image");
  }
  // Browser masks use white = edit; GPT edits transparent pixels, so invert luminance.
  const alpha = await maskImage
    .flatten({ background: "black" })
    .greyscale()
    .negate()
    .raw()
    .toBuffer();
  if (alpha.every((value) => value === 255)) throw new Error("Inpaint mask selects no pixels");
  const convertedMask = await sharp({
    create: {
      width: source.info.width,
      height: source.info.height,
      channels: 3,
      background: "black",
    },
  })
    .joinChannel(alpha, {
      raw: {
        width: source.info.width,
        height: source.info.height,
        channels: 1,
      },
    })
    .png()
    .toBuffer();
  const outputs = [];
  for (const buffer of [source.data, convertedMask]) {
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
