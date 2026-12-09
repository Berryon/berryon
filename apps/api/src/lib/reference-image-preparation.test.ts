import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";
import { getDb } from "../db";
import { mediaUploads, user } from "../db/schema";
import { GenerationTaskSubmissionError } from "./generation-task-service-helpers";
import { mediaCdnUrl } from "./media-url";
import { evaluateTaskReferenceImages } from "./reference-image-preparation";

describe("evaluateTaskReferenceImages", () => {
  let userId: string;

  beforeEach(async () => {
    const db = getDb();
    userId = `ref-prep-${randomUUID()}`;
    await db.insert(user).values({
      id: userId,
      name: "Ref Prep Tester",
      email: `${userId}@example.com`,
      emailVerified: true,
    });
  });

  async function seedUpload(input: {
    width: number;
    height: number;
    fileSize: number;
    mimeType: string;
    ext?: string;
  }): Promise<string> {
    const db = getDb();
    const id = randomUUID();
    const ext = input.ext ?? "jpg";
    const r2Key = `users/${userId}/media-inputs/${id}.${ext}`;
    await db.insert(mediaUploads).values({
      id,
      userId,
      purpose: "canvas",
      r2Key,
      stagingKey: `generation-staging/uploads/${id}.${ext}`,
      filename: `sample.${ext}`,
      mimeType: input.mimeType,
      declaredSize: input.fileSize,
      fileSize: input.fileSize,
      width: input.width,
      height: input.height,
      confirmedAt: new Date(),
    });
    return mediaCdnUrl(r2Key);
  }

  it("passes compliant image references through without preparation and flags 45MP inputs", async () => {
    const normalUrl = await seedUpload({
      width: 2048,
      height: 1536,
      fileSize: 2_500_000,
      mimeType: "image/jpeg",
    });
    const hugeUrl = await seedUpload({
      width: 7498,
      height: 6031,
      fileSize: 18_130_690,
      mimeType: "image/jpeg",
    });

    const toPrepare = await evaluateTaskReferenceImages({
      type: "image_generate",
      request: {
        prompt: "edit photo",
        model: "gpt-image-2.5-flare",
        aspectRatio: "1:1",
        imageSize: "1K",
        numberOfImages: 1,
        referenceImages: [normalUrl, hugeUrl],
      },
    });

    expect(toPrepare).toEqual([hugeUrl]);
  });

  it("flags 3000px startImage for video_generate while passing 1920px endImage through", async () => {
    const bigStart = await seedUpload({
      width: 3000,
      height: 2000,
      fileSize: 2_000_000,
      mimeType: "image/jpeg",
    });
    const okEnd = await seedUpload({
      width: 1920,
      height: 1080,
      fileSize: 1_500_000,
      mimeType: "image/jpeg",
    });

    const toPrepare = await evaluateTaskReferenceImages({
      type: "video_generate",
      request: {
        prompt: "smooth transition",
        model: "seedance-2.0",
        aspectRatio: "16:9",
        duration: 5,
        startImage: bigStart,
        endImage: okEnd,
      },
    });

    expect(toPrepare).toEqual([bigStart]);
  });

  it("hard-rejects GIF and >100MP inputs at submission time", async () => {
    const gifUrl = await seedUpload({
      width: 512,
      height: 512,
      fileSize: 200_000,
      mimeType: "image/gif",
      ext: "gif",
    });

    await expect(
      evaluateTaskReferenceImages({
        type: "image_generate",
        request: {
          prompt: "use gif",
          model: "gpt-image-2.5-flare",
          aspectRatio: "1:1",
          imageSize: "1K",
          numberOfImages: 1,
          referenceImages: [gifUrl],
        },
      }),
    ).rejects.toMatchObject({
      status: 400,
      code: "INVALID_REFERENCE_IMAGE",
    });

    const bombUrl = await seedUpload({
      width: 12000,
      height: 9000,
      fileSize: 5_000_000,
      mimeType: "image/jpeg",
    });

    await expect(
      evaluateTaskReferenceImages({
        type: "video_generate",
        request: {
          prompt: "animate",
          model: "seedance-2.0",
          aspectRatio: "16:9",
          duration: 5,
          startImage: bombUrl,
        },
      }),
    ).rejects.toSatisfy(
      (err: unknown) =>
        err instanceof GenerationTaskSubmissionError &&
        err.status === 400 &&
        err.code === "REFERENCE_IMAGE_TOO_LARGE",
    );
  });
});
