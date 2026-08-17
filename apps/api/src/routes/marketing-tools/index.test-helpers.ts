import { randomUUID } from "node:crypto";
import { getDb } from "../../db";
import { aiImages, generationTasks } from "../../db/schema";
import type { createMockServices } from "../../test/mocks";

export function marketingUploadKey(userId: string, filename = "source.png") {
  return `users/${userId}/marketing-tools/uploads/${filename}`;
}

export function registerMarketingUpload(
  r2Service: ReturnType<typeof createMockServices>["r2Service"],
  userId: string,
  filename = "source.png",
  size = 1024,
) {
  const key = marketingUploadKey(userId, filename);
  r2Service.setHeadSize(key, size);
  return `https://img.berryon.art/${key}`;
}

export async function createSucceededMarketingImage(userId: string) {
  const db = getDb();
  const taskId = randomUUID();
  const mediaId = randomUUID();

  await db.insert(generationTasks).values({
    id: taskId,
    projectId: null,
    userId,
    source: "marketing_tool",
    type: "image_generate",
    status: "succeeded",
    priority: 0,
    requestPayload: {
      operation: "generate",
      payload: {
        prompt: "Create a comparison infographic",
        model: "gpt-image-2",
        aspectRatio: "4:5",
        imageSize: "1K",
        numberOfImages: 1,
      },
    },
    provider: "fal",
    providerModel: "gpt-image-2",
    creditsReserved: 50,
    creditsReservationStatus: "consumed",
    results: [
      {
        mediaId,
        url: "https://img.berryon.art/marketing-tools/task/image.png",
        mediaType: "image",
      },
    ],
    attemptCount: 1,
    finishedAt: new Date("2026-03-22T00:00:00.000Z"),
  } as never);

  await db.insert(aiImages).values({
    id: mediaId,
    projectId: null,
    userId,
    source: "ai",
    mediaType: "image",
    prompt: "Create a comparison infographic",
    model: "gpt-image-2",
    aspectRatio: "4:5",
    imageSize: "1K",
    r2Key: "marketing-tools/task/image.png",
    r2Url: "https://img.berryon.art/marketing-tools/task/image.png",
    width: 1024,
    height: 1280,
    fileSize: 123,
    mimeType: "image/png",
    creditsUsed: 50,
    status: "completed",
  } as never);

  return { db, mediaId, taskId };
}
