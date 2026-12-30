import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { describe, expect, it } from "vitest";
import { getDb } from "../../db";
import { exploreAssets, exploreWorks } from "../../db/schema";
import { sanitizePublicRequestPayload } from "../../lib/explore-service-helpers";
import { createTestProject, createTestUser } from "../../test/setup";
import { seedExploreWork } from "./explore-test-helpers";
import exploreRoute from "./index";

function createTestApp() {
  const app = new Hono();
  app.route("/api/explore", exploreRoute);
  return app;
}

describe("explore route regressions", () => {
  it("never exposes execution specs, even when references are public", () => {
    const sanitized = sanitizePublicRequestPayload(
      {
        prompt: "public prompt",
        executionSpec: { endpoint: "fal-ai/private", input: { image_url: "https://private" } },
        payload: {
          executionSpec: { endpoint: "v1/images/generations", input: { model: "private" } },
        },
      },
      true,
    );

    expect(sanitized).toEqual({ prompt: "public prompt", payload: {} });
  });

  it("removes every media link when references are hidden", () => {
    const url = "https://img.berryon.ai/users/u1/private";
    const payload = {
      operation: "generate",
      metadata: {
        displayPrompt: "public prompt",
        preparedInputUrls: [`${url}/prepared.png`],
        agentArtifact: { editBaseUrl: `${url}/base.png`, supersedesShapeIds: ["shape:1"] },
        exactLogo: { logoUrl: `${url}/logo.png`, x: 0.5 },
      },
      payload: {
        prompt: "https://example.com is the brand",
        model: "seedance-2.0",
        referenceVideos: [`${url}/clip.mp4`],
        referenceAudios: [`${url}/voice.mp3`],
        referenceAssets: ["asset://private-character"],
        futureField: { nested: [`${url}/future.png`] },
      },
    };

    expect(sanitizePublicRequestPayload(payload, false)).toEqual({
      operation: "generate",
      metadata: {
        displayPrompt: "public prompt",
        agentArtifact: { supersedesShapeIds: ["shape:1"] },
      },
      payload: {
        prompt: "https://example.com is the brand",
        model: "seedance-2.0",
        futureField: {},
      },
    });
    expect(sanitizePublicRequestPayload(payload, true)).toEqual(payload);
  });

  it("strips hidden reference fields from public detail request payloads", async () => {
    const user = await createTestUser({ balanceMicroUsd: 10_000_000 });
    const project = await createTestProject(user.id);
    const seeded = await seedExploreWork({
      userId: user.id,
      projectId: project.id,
      promptVisibility: "public",
    });
    const payloadWithReferences = {
      ...seeded.requestPayload,
      referenceImages: ["https://img.berryon.ai/references/ref-1.png"],
      startImage: "https://img.berryon.ai/references/start.png",
      endImage: "https://img.berryon.ai/references/end.png",
      videoUrl: "https://img.berryon.ai/references/source.mp4",
      imageUrl: "https://img.berryon.ai/references/source.png",
    };

    await getDb()
      .update(exploreAssets)
      .set({ requestPayloadSnapshot: payloadWithReferences })
      .where(eq(exploreAssets.id, seeded.assetId));

    const res = await createTestApp().request("/api/explore/detail", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ workId: seeded.workId }),
    });

    expect(res.status).toBe(200);
    const json: any = await res.json();
    const requestPayload = json.data.work.assets[0].requestPayload;
    expect(json.data.work.referencesVisibility).toBe("hidden");
    expect(json.data.work.assets[0].prompt).toBe(seeded.requestPayload.prompt);
    expect(requestPayload).toMatchObject({
      prompt: seeded.requestPayload.prompt,
      model: seeded.requestPayload.model,
      aspectRatio: seeded.requestPayload.aspectRatio,
      imageSize: seeded.requestPayload.imageSize,
      numberOfImages: seeded.requestPayload.numberOfImages,
    });
    expect(requestPayload).not.toHaveProperty("referenceImages");
    expect(requestPayload).not.toHaveProperty("startImage");
    expect(requestPayload).not.toHaveProperty("endImage");
    expect(requestPayload).not.toHaveProperty("videoUrl");
    expect(requestPayload).not.toHaveProperty("imageUrl");
  });

  it("strips hidden reference fields from tagged nested request payloads", async () => {
    const user = await createTestUser({ balanceMicroUsd: 10_000_000 });
    const project = await createTestProject(user.id);
    const seeded = await seedExploreWork({
      userId: user.id,
      projectId: project.id,
      promptVisibility: "public",
    });
    const taggedPayload = {
      operation: "image_generate",
      payload: {
        prompt: seeded.requestPayload.prompt,
        model: seeded.requestPayload.model,
        aspectRatio: seeded.requestPayload.aspectRatio,
        imageSize: seeded.requestPayload.imageSize,
        referenceImages: ["https://img.berryon.ai/references/ref-1.png"],
        imageUrl: "https://img.berryon.ai/references/source.png",
      },
    };

    await getDb()
      .update(exploreAssets)
      .set({ requestPayloadSnapshot: taggedPayload })
      .where(eq(exploreAssets.id, seeded.assetId));

    const res = await createTestApp().request("/api/explore/detail", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ workId: seeded.workId }),
    });

    expect(res.status).toBe(200);
    const json: any = await res.json();
    const requestPayload = json.data.work.assets[0].requestPayload;
    expect(json.data.work.referencesVisibility).toBe("hidden");
    expect(json.data.work.assets[0].prompt).toBe(seeded.requestPayload.prompt);
    expect(requestPayload.operation).toBe("image_generate");
    expect(requestPayload.payload).toMatchObject({
      prompt: seeded.requestPayload.prompt,
      model: seeded.requestPayload.model,
      aspectRatio: seeded.requestPayload.aspectRatio,
      imageSize: seeded.requestPayload.imageSize,
    });
    expect(requestPayload.payload).not.toHaveProperty("referenceImages");
    expect(requestPayload.payload).not.toHaveProperty("imageUrl");
  });

  it("strips hidden moodboard reference snapshots from tagged metadata", async () => {
    const user = await createTestUser({ balanceMicroUsd: 10_000_000 });
    const project = await createTestProject(user.id);
    const seeded = await seedExploreWork({
      userId: user.id,
      projectId: project.id,
      promptVisibility: "public",
    });
    const taggedPayload = {
      operation: "image_generate",
      metadata: {
        moodboard: {
          id: "11111111-1111-4111-8111-111111111111",
          name: "Editorial Glass",
          styleSummary: "Soft daylight and reflective glass",
          sourceReferenceImages: ["https://img.berryon.ai/references/source.png"],
          appliedReferenceImages: ["https://img.berryon.ai/references/applied.png"],
          truncated: false,
        },
      },
      payload: {
        prompt: seeded.requestPayload.prompt,
        model: seeded.requestPayload.model,
        aspectRatio: seeded.requestPayload.aspectRatio,
      },
    };

    await getDb()
      .update(exploreAssets)
      .set({ requestPayloadSnapshot: taggedPayload })
      .where(eq(exploreAssets.id, seeded.assetId));

    const res = await createTestApp().request("/api/explore/detail", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ workId: seeded.workId }),
    });

    expect(res.status).toBe(200);
    const json: any = await res.json();
    const moodboard = json.data.work.assets[0].requestPayload.metadata.moodboard;
    expect(moodboard).toMatchObject({
      id: "11111111-1111-4111-8111-111111111111",
      name: "Editorial Glass",
      styleSummary: "Soft daylight and reflective glass",
      truncated: false,
    });
    expect(moodboard).not.toHaveProperty("sourceReferenceImages");
    expect(moodboard).not.toHaveProperty("appliedReferenceImages");
  });

  it("strips hidden snake case reference fields from tagged nested request payloads", async () => {
    const user = await createTestUser({ balanceMicroUsd: 10_000_000 });
    const project = await createTestProject(user.id);
    const seeded = await seedExploreWork({
      userId: user.id,
      projectId: project.id,
      promptVisibility: "public",
    });
    const taggedPayload = {
      operation: "video_generate",
      payload: {
        prompt: seeded.requestPayload.prompt,
        model: seeded.requestPayload.model,
        duration: 5,
        reference_image_urls: ["https://img.berryon.ai/references/ref-1.png"],
        reference_image_url: "https://img.berryon.ai/references/ref-2.png",
        input_image_url: "https://img.berryon.ai/references/input.png",
        source_video_url: "https://img.berryon.ai/references/source.mp4",
      },
    };

    await getDb()
      .update(exploreAssets)
      .set({ requestPayloadSnapshot: taggedPayload })
      .where(eq(exploreAssets.id, seeded.assetId));

    const res = await createTestApp().request("/api/explore/detail", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ workId: seeded.workId }),
    });

    expect(res.status).toBe(200);
    const json: any = await res.json();
    const requestPayload = json.data.work.assets[0].requestPayload;
    expect(json.data.work.referencesVisibility).toBe("hidden");
    expect(requestPayload.operation).toBe("video_generate");
    expect(requestPayload.payload).toMatchObject({
      prompt: seeded.requestPayload.prompt,
      model: seeded.requestPayload.model,
      duration: 5,
    });
    expect(requestPayload.payload).not.toHaveProperty("reference_image_urls");
    expect(requestPayload.payload).not.toHaveProperty("reference_image_url");
    expect(requestPayload.payload).not.toHaveProperty("input_image_url");
    expect(requestPayload.payload).not.toHaveProperty("source_video_url");
  });

  it("strips hidden source data fields from tagged nested request payloads", async () => {
    const user = await createTestUser({ balanceMicroUsd: 10_000_000 });
    const project = await createTestProject(user.id);
    const seeded = await seedExploreWork({
      userId: user.id,
      projectId: project.id,
      promptVisibility: "public",
    });
    const taggedPayload = {
      operation: "upscale",
      payload: {
        prompt: seeded.requestPayload.prompt,
        imageData: "data:image/png;base64,source-image",
        maskData: "data:image/png;base64,mask-image",
        upscaleFactor: 2,
      },
    };

    await getDb()
      .update(exploreAssets)
      .set({ requestPayloadSnapshot: taggedPayload })
      .where(eq(exploreAssets.id, seeded.assetId));

    const res = await createTestApp().request("/api/explore/detail", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ workId: seeded.workId }),
    });

    expect(res.status).toBe(200);
    const json: any = await res.json();
    const requestPayload = json.data.work.assets[0].requestPayload;
    expect(json.data.work.referencesVisibility).toBe("hidden");
    expect(json.data.work.assets[0].prompt).toBe(seeded.requestPayload.prompt);
    expect(requestPayload.operation).toBe("upscale");
    expect(requestPayload.payload).toMatchObject({
      prompt: seeded.requestPayload.prompt,
      upscaleFactor: 2,
    });
    expect(requestPayload.payload).not.toHaveProperty("imageData");
    expect(requestPayload.payload).not.toHaveProperty("maskData");
  });

  it("returns public reference media even when the prompt is hidden", async () => {
    const user = await createTestUser({ balanceMicroUsd: 10_000_000 });
    const project = await createTestProject(user.id);
    const seeded = await seedExploreWork({
      userId: user.id,
      projectId: project.id,
      promptVisibility: "hidden",
    });
    const taggedPayload = {
      operation: "video_generate",
      payload: {
        prompt: seeded.requestPayload.prompt,
        model: seeded.requestPayload.model,
        referenceImages: ["https://img.berryon.ai/references/ref-1.png"],
        startImageUrl: "https://img.berryon.ai/references/start.png",
        end_image_url: "https://img.berryon.ai/references/end.png",
        videoUrl: "https://img.berryon.ai/references/source.mp4",
      },
    };

    await getDb()
      .update(exploreWorks)
      .set({ referencesVisibility: "public" })
      .where(eq(exploreWorks.id, seeded.workId));
    await getDb()
      .update(exploreAssets)
      .set({ requestPayloadSnapshot: taggedPayload })
      .where(eq(exploreAssets.id, seeded.assetId));

    const res = await createTestApp().request("/api/explore/detail", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ workId: seeded.workId }),
    });

    expect(res.status).toBe(200);
    const json: any = await res.json();
    const asset = json.data.work.assets[0];
    expect(json.data.work.referencesVisibility).toBe("public");
    expect(asset.prompt).toBeNull();
    expect(asset.requestPayload).toBeNull();
    expect(asset.references).toHaveLength(4);
    expect(asset.references).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          mediaId: expect.stringMatching(
            /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
          ),
          mediaType: "image",
          url: "https://img.berryon.ai/references/ref-1.png",
          width: null,
          height: null,
        }),
        expect.objectContaining({
          mediaType: "image",
          url: "https://img.berryon.ai/references/start.png",
        }),
        expect.objectContaining({
          mediaType: "image",
          url: "https://img.berryon.ai/references/end.png",
        }),
        expect.objectContaining({
          mediaType: "video",
          url: "https://img.berryon.ai/references/source.mp4",
        }),
      ]),
    );
  });

  it("rejects malformed list cursors", async () => {
    const res = await createTestApp().request("/api/explore/list", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ size: 2, cursor: "not-a-valid-cursor" }),
    });

    expect(res.status).toBe(400);
    const json: any = await res.json();
    expect(json.success).toBe(false);
    expect(json.error.code).toBe("BAD_REQUEST");
  });

  it("rejects list cursors with non-uuid ids", async () => {
    const res = await createTestApp().request("/api/explore/list", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        size: 2,
        cursor: "2026-01-01T00:00:00.000Z|not-a-uuid",
      }),
    });

    expect(res.status).toBe(400);
    const json: any = await res.json();
    expect(json.success).toBe(false);
    expect(json.error.code).toBe("BAD_REQUEST");
  });

  it("uses the last returned work for the next cursor", async () => {
    const user = await createTestUser({ balanceMicroUsd: 10_000_000 });
    const project = await createTestProject(user.id);
    const first = await seedExploreWork({ userId: user.id, projectId: project.id, title: "First" });
    const second = await seedExploreWork({
      userId: user.id,
      projectId: project.id,
      title: "Second",
    });
    const third = await seedExploreWork({ userId: user.id, projectId: project.id, title: "Third" });

    await getDb()
      .update(exploreWorks)
      .set({ updatedAt: new Date("2026-04-23T10:00:00.000Z") })
      .where(eq(exploreWorks.id, first.workId));
    await getDb()
      .update(exploreWorks)
      .set({ updatedAt: new Date("2026-04-22T10:00:00.000Z") })
      .where(eq(exploreWorks.id, second.workId));
    await getDb()
      .update(exploreWorks)
      .set({ updatedAt: new Date("2026-04-21T10:00:00.000Z") })
      .where(eq(exploreWorks.id, third.workId));

    const app = createTestApp();
    const firstPageRes = await app.request("/api/explore/list", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ size: 2 }),
    });
    const firstPage: any = await firstPageRes.json();

    expect(firstPage.data.works.map((work: any) => work.id)).toEqual([first.workId, second.workId]);
    expect(firstPage.data.nextCursor).not.toBeNull();

    const secondPageRes = await app.request("/api/explore/list", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ size: 2, cursor: firstPage.data.nextCursor }),
    });
    const secondPage: any = await secondPageRes.json();

    expect(secondPage.data.works.map((work: any) => work.id)).toEqual([third.workId]);
    expect(secondPage.data.nextCursor).toBeNull();
  });
});
