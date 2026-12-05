import { type AspectRatio, getImageModelConfig } from "@repo/shared";
import {
  buildMarketingToolImageBody,
  sendMarketingToolImageBody,
  uploadMarketingToolImage,
} from "@/lib/marketing-tool-client";
import { writeStorage } from "../../../marketing/lib/marketing-tools-api";

function rememberCompactSource(storageKey: string, taskId: string, url: string) {
  writeStorage(`${storageKey}:source`, `${taskId}\n${url}`);
}

async function getBackgroundAspectRatio(file: File): Promise<AspectRatio> {
  const bitmap = await createImageBitmap(file);
  const ratio = bitmap.width / bitmap.height;
  bitmap.close();
  const supported = getImageModelConfig("nano-banana-2.1").supportedAspectRatios.filter(
    (value) => value !== "auto",
  );
  function distance(value: string) {
    const [w, h] = value.split(":").map(Number);
    return Math.abs(Math.log(w / h / ratio));
  }
  return supported.reduce((best, next) => (distance(next) < distance(best) ? next : best));
}

export async function submitCompactImage(
  input: Parameters<typeof buildMarketingToolImageBody>[0],
  file: File | undefined,
  owner: string,
  storageKey: string,
) {
  const referenceImageUrl = file ? await uploadMarketingToolImage(file, owner) : undefined;
  const aspectRatio =
    input.toolSlug === "ai-background-changer" && file
      ? await getBackgroundAspectRatio(file)
      : input.aspectRatio;
  const body = buildMarketingToolImageBody({ ...input, aspectRatio, referenceImageUrl });
  const response = await sendMarketingToolImageBody(body, { key: crypto.randomUUID(), owner });
  if (referenceImageUrl) rememberCompactSource(storageKey, response.task.id, referenceImageUrl);
  return response;
}
