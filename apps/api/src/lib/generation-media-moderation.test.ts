import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "../db";
import { mediaUploads } from "../db/schema";
import { createTestUser } from "../test/setup";
import { submitGenerationTask } from "./generation-task-service";

const deleteFromR2 = vi.fn(async () => undefined);
vi.mock("./r2", () => ({
  deleteFromR2: (...args: unknown[]) => deleteFromR2(...(args as [])),
  isR2Configured: () => true,
}));

import {
  assertRetryMediaModerated,
  assertSubmissionMediaModerated,
  classifyImageModeration,
  clearMediaModerationCache,
  deleteBlockedUploads,
  imageKeysFromMediaInputs,
  isImageKey,
  isImmutableModeratableKey,
  keyFromMediaUrl,
  MEDIA_BLOCKED_REASON,
  moderateImageKeys,
} from "./generation-media-moderation";

const originalEnv = { ...process.env };
const CDN = "https://cdn.berryon.ai";
const resultKey = "generation-results/task/attempt/0";
const resultUrl = `https://media.berryon.ai/${resultKey}`;

function moderationBody(sexual: boolean) {
  return { results: [{ flagged: sexual, categories: { sexual }, category_scores: { sexual } }] };
}

function stubModeration(handler: (urls: string[]) => boolean | "error") {
  const seen: string[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (_url: string, init: RequestInit) => {
      const body = JSON.parse(String(init.body)) as {
        input: { type: string; image_url: { url: string } }[];
      };
      // The endpoint accepts exactly one image per request; assert the shape we rely on.
      expect(body.input).toHaveLength(1);
      expect(body.input[0]?.type).toBe("image_url");
      seen.push(body.input[0]?.image_url.url ?? "");
      const verdict = handler(seen);
      if (verdict === "error") return new Response("boom", { status: 503 });
      return new Response(JSON.stringify(moderationBody(verdict)));
    }),
  );
  return seen;
}

async function upload(userId: string, key: string) {
  const [row] = await getDb()
    .insert(mediaUploads)
    .values({
      userId,
      projectId: null,
      purpose: "canvas",
      r2Key: key,
      stagingKey: `${key}.staging`,
      filename: key.split("/").pop() ?? "file",
      mimeType: "image/jpeg",
      declaredSize: 1024,
      confirmedAt: new Date(),
    })
    .returning();
  return row;
}

beforeEach(() => {
  process.env = {
    ...originalEnv,
    APIMART_API_KEY: "test-key",
    GENERATION_PROMPT_MODERATION_IN_TEST: "1",
  };
  delete process.env.GENERATION_MEDIA_MODERATION_FAIL_CLOSED;
  deleteFromR2.mockClear();
});

afterEach(() => {
  process.env = { ...originalEnv };
  vi.unstubAllGlobals();
});

describe("media input extraction", () => {
  it("keeps extensionless Workflow image results", () => {
    expect(imageKeysFromMediaInputs([resultUrl])).toEqual([resultKey]);
  });

  it("checks the source image of a raw Bria decomposition submission", async () => {
    const account = await createTestUser();
    const seen = stubModeration(() => true);
    const imageUrl = `${CDN}/projects/p/images/bria-source.jpg`;
    await expect(
      submitGenerationTask({
        type: "image_decompose",
        userId: account.id,
        projectId: null,
        aiService: { canExecuteModel: () => true, canExecuteProvider: () => true },
        request: { model: "bria-ad-delayer", imageUrl, textMode: "svg" },
      }),
    ).rejects.toMatchObject({ code: "GENERATION_CONTENT_BLOCKED" });
    expect(seen).toEqual([imageUrl]);
  });

  it("keeps images, drops videos and duplicates", () => {
    expect(
      imageKeysFromMediaInputs([
        `${CDN}/projects/p/images/a.jpg`,
        `${CDN}/projects/p/images/a.jpg`,
        `${CDN}/projects/p/videos/b.mp4`,
        `${CDN}/projects/p/images/c.png`,
      ]),
    ).toEqual(["projects/p/images/a.jpg", "projects/p/images/c.png"]);
  });

  it("ignores values that are not media URLs", () => {
    expect(imageKeysFromMediaInputs(["not a url", "https://example.com/a.jpg", ""])).toEqual([]);
  });

  it("decodes encoded keys and recognizes image extensions", () => {
    expect(keyFromMediaUrl(`${CDN}/projects/a%20b/images/x.webp`)).toBe(
      "projects/a b/images/x.webp",
    );
    expect(keyFromMediaUrl("https://media.berryon.ai/projects/p/images/x.webp")).toBe(
      "projects/p/images/x.webp",
    );
    expect(keyFromMediaUrl("https://example.com/projects/p/images/x.webp")).toBeNull();
    expect(keyFromMediaUrl("http://media.berryon.ai/projects/p/images/x.webp")).toBeNull();
    expect(isImageKey("projects/p/images/x.HEIC")).toBe(true);
    expect(isImageKey("projects/p/videos/x.mp4")).toBe(false);
  });
});

describe("media moderation verdicts", () => {
  it("blocks only the keys the provider flagged", async () => {
    stubModeration((urls) => urls.length > 1);
    await expect(
      moderateImageKeys(["projects/p/images/a.jpg", "projects/p/images/b.jpg"]),
    ).resolves.toEqual({ kind: "blocked", keys: ["projects/p/images/b.jpg"] });
  });

  it("clears when nothing is flagged and skips the call entirely without images", async () => {
    const seen = stubModeration(() => false);
    await expect(moderateImageKeys(["projects/p/images/a.jpg"])).resolves.toEqual({
      kind: "clear",
    });
    expect(seen).toHaveLength(1);
    await expect(moderateImageKeys([])).resolves.toEqual({ kind: "clear" });
    expect(seen).toHaveLength(1);
  });

  it("treats a partial outage as unavailable instead of clean", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("boom", { status: 503 })),
    );
    await expect(moderateImageKeys(["projects/p/images/a.jpg"])).resolves.toMatchObject({
      kind: "unavailable",
    });
  });

  it("classifies an empty result set as clear", () => {
    expect(classifyImageModeration([], [])).toEqual({ kind: "clear" });
  });
});

describe("blocked media cleanup", () => {
  it("deletes only this user's own upload rows and objects", async () => {
    const owner = await createTestUser({});
    const other = await createTestUser({});
    const mine = `projects/${randomUUID()}/images/mine.jpg`;
    const theirs = `projects/${randomUUID()}/images/theirs.jpg`;
    await upload(owner.id, mine);
    await upload(other.id, theirs);

    const deleted = await deleteBlockedUploads(owner.id, [mine, theirs]);

    expect(deleted).toEqual([mine]);
    expect(deleteFromR2).toHaveBeenCalledTimes(1);
    expect(deleteFromR2).toHaveBeenCalledWith(mine);
    const remaining = await getDb()
      .select()
      .from(mediaUploads)
      .where(eq(mediaUploads.userId, owner.id));
    expect(remaining).toHaveLength(0);
    const untouched = await getDb()
      .select()
      .from(mediaUploads)
      .where(eq(mediaUploads.userId, other.id));
    expect(untouched).toHaveLength(1);
  });
});

describe("extensionless Workflow results", () => {
  beforeEach(() => {
    delete process.env.S3_PUBLIC_URL;
    delete process.env.R2_CDN_DOMAIN;
  });

  it("blocks a flagged decomposition source using the canonical CDN URL", async () => {
    const owner = await createTestUser();
    const seen = stubModeration(() => true);
    await expect(
      assertSubmissionMediaModerated({
        userId: owner.id,
        taskType: "image_decompose",
        requestPayload: { operation: "decompose", payload: { imageUrl: resultUrl } },
      }),
    ).rejects.toMatchObject({ code: "GENERATION_CONTENT_BLOCKED" });
    expect(seen).toEqual([`${CDN}/${resultKey}`]);
    expect(deleteFromR2).not.toHaveBeenCalled();
  });

  it("skips source and reference videos on submission", async () => {
    const owner = await createTestUser();
    const seen = stubModeration(() => true);
    await assertSubmissionMediaModerated({
      userId: owner.id,
      taskType: "video_edit",
      requestPayload: { videoUrl: resultUrl },
    });
    await assertSubmissionMediaModerated({
      userId: owner.id,
      taskType: "video_generate",
      requestPayload: { referenceVideos: [resultUrl] },
    });
    expect(seen).toEqual([]);
  });

  it("skips a video edit but blocks a flagged upscale source on retry", async () => {
    const owner = await createTestUser();
    const seen = stubModeration(() => true);
    await assertRetryMediaModerated({
      userId: owner.id,
      tasks: [{ type: "video_edit", providerModel: "", requestPayload: { videoUrl: resultUrl } }],
    });
    expect(seen).toEqual([]);
    await expect(
      assertRetryMediaModerated({
        userId: owner.id,
        tasks: [
          {
            type: "image_generate",
            providerModel: "",
            requestPayload: { operation: "upscale", payload: { imageData: resultUrl } },
          },
        ],
      }),
    ).rejects.toMatchObject({ code: "GENERATION_CONTENT_BLOCKED" });
    expect(seen).toEqual([`${CDN}/${resultKey}`]);
  });
});

describe("submission gate", () => {
  it("refuses the submission, removes the upload and never creates a task", async () => {
    const owner = await createTestUser({});
    const key = `projects/${randomUUID()}/images/flagged.jpg`;
    await upload(owner.id, key);
    stubModeration(() => true);

    const rejection = await assertSubmissionMediaModerated({
      userId: owner.id,
      taskType: "image_generate",
      requestPayload: { prompt: "a serene mountain", referenceImages: [`${CDN}/${key}`] },
    }).catch((error: unknown) => error);

    expect(rejection).toMatchObject({ status: 403, code: "GENERATION_CONTENT_BLOCKED" });
    expect((rejection as { auditReason?: string }).auditReason).toBe(MEDIA_BLOCKED_REASON);
    expect(deleteFromR2).toHaveBeenCalledWith(key);
    expect(
      await getDb().select().from(mediaUploads).where(eq(mediaUploads.userId, owner.id)),
    ).toHaveLength(0);
  });

  it("passes a clean reference image and does nothing without images", async () => {
    const owner = await createTestUser({});
    const seen = stubModeration(() => false);
    await expect(
      assertSubmissionMediaModerated({
        userId: owner.id,
        taskType: "image_generate",
        requestPayload: { prompt: "a serene mountain", referenceImages: [`${CDN}/p/a.jpg`] },
      }),
    ).resolves.toBeUndefined();
    expect(seen).toHaveLength(1);

    await expect(
      assertSubmissionMediaModerated({
        userId: owner.id,
        taskType: "image_generate",
        requestPayload: { prompt: "a serene mountain" },
      }),
    ).resolves.toBeUndefined();
    expect(seen).toHaveLength(1);
  });

  it("only reads video inputs as non-images, so a video task is not gated on them", async () => {
    const owner = await createTestUser({});
    const seen = stubModeration(() => true);
    await expect(
      assertSubmissionMediaModerated({
        userId: owner.id,
        taskType: "video_edit",
        requestPayload: { prompt: "clip", videoUrl: `${CDN}/p/v.mp4` },
      }),
    ).resolves.toBeUndefined();
    expect(seen).toHaveLength(0);
  });

  it("continues on an outage by default and refuses when fail-closed is set", async () => {
    const owner = await createTestUser({});
    const key = `projects/${randomUUID()}/images/x.jpg`;
    const request = {
      userId: owner.id,
      taskType: "image_generate",
      requestPayload: { prompt: "p", referenceImages: [`${CDN}/${key}`] },
    };
    stubModeration(() => "error");
    await expect(assertSubmissionMediaModerated(request)).resolves.toBeUndefined();

    process.env.GENERATION_MEDIA_MODERATION_FAIL_CLOSED = "1";
    await expect(assertSubmissionMediaModerated(request)).rejects.toMatchObject({
      status: 403,
      code: "GENERATION_CONTENT_BLOCKED",
    });
  });

  it("is inert in tests unless explicitly opted in", async () => {
    delete process.env.GENERATION_PROMPT_MODERATION_IN_TEST;
    const owner = await createTestUser({});
    const seen = stubModeration(() => true);
    await expect(
      assertSubmissionMediaModerated({
        userId: owner.id,
        taskType: "image_generate",
        requestPayload: { prompt: "p", referenceImages: [`${CDN}/p/a.jpg`] },
      }),
    ).resolves.toBeUndefined();
    expect(seen).toHaveLength(0);
  });

  it("caches clear verdicts only for server-finalized immutable keys and never caches presigned-PUT or blocked keys", async () => {
    process.env.GENERATION_MEDIA_MODERATION_CACHE_IN_TEST = "1";
    clearMediaModerationCache();
    expect(isImmutableModeratableKey("generation-results/t1/a1/0.png")).toBe(true);
    expect(isImmutableModeratableKey("assets/u1/img.png")).toBe(false);
    expect(isImmutableModeratableKey("projects/u1/img.png")).toBe(false);
    expect(isImmutableModeratableKey("uploads/u1/img.png")).toBe(false);
    expect(isImmutableModeratableKey("media-uploads/u1/img.png")).toBe(false);
    expect(isImmutableModeratableKey("staging/u1/img.png")).toBe(false);
    expect(isImmutableModeratableKey("media-uploads/u1/staging/img.png")).toBe(false);
    expect(isImmutableModeratableKey("generation-prepared/t1/a1/0.png")).toBe(false);

    const seenClear = stubModeration(() => false);
    const immutableKey = `generation-results/${randomUUID()}/a1/0.png`;
    const presignedAssetKey = `assets/${randomUUID()}/mutable.png`;

    await expect(moderateImageKeys([immutableKey])).resolves.toEqual({ kind: "clear" });
    await expect(moderateImageKeys([immutableKey])).resolves.toEqual({ kind: "clear" });
    expect(seenClear).toHaveLength(1);

    await expect(moderateImageKeys([presignedAssetKey])).resolves.toEqual({ kind: "clear" });
    await expect(moderateImageKeys([presignedAssetKey])).resolves.toEqual({ kind: "clear" });
    expect(seenClear).toHaveLength(3);

    const seenBlocked = stubModeration(() => true);
    const badKey = `generation-results/${randomUUID()}/a1/blocked.png`;
    await expect(moderateImageKeys([badKey])).resolves.toEqual({
      kind: "blocked",
      keys: [badKey],
    });
    await expect(moderateImageKeys([badKey])).resolves.toEqual({
      kind: "blocked",
      keys: [badKey],
    });
    expect(seenBlocked).toHaveLength(2);
    clearMediaModerationCache();
  });
});
