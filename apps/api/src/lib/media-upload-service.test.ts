import { publicMediaAssets } from "@repo/shared";
import { eq } from "drizzle-orm";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { db } from "../db";
import { aiImages, mediaUploads, userStorageUsage } from "../db/schema";
import { MockR2Service } from "../test/mocks";
import { createTestProject, createTestUser } from "../test/setup";
import {
  assertMediaResourceAccess,
  mediaResourceKey,
  readVerifiedImageDimensions,
} from "./media-resource-access";
import { cleanupAbandonedMediaUploads } from "./media-upload-cleanup";
import { confirmMediaUpload, createMediaUpload } from "./media-upload-service";

async function uploadFixture(purpose: "canvas" | "mask" | "marketing" = "mask") {
  const account = await createTestUser();
  const project = await createTestProject(account.id);
  const r2 = new MockR2Service();
  const bytes = await sharp({ create: { width: 16, height: 8, channels: 3, background: "white" } })
    .png()
    .toBuffer();
  const scope = {
    userId: account.id,
    ...(purpose === "marketing" ? {} : { projectId: project.id }),
    purpose,
  };
  const presign = await createMediaUpload(
    { ...scope, filename: "mask.png", contentType: "image/png", fileSize: bytes.length },
    r2,
  );
  const [receipt] = await db.select().from(mediaUploads).where(eq(mediaUploads.r2Key, presign.key));
  r2.setObject(receipt!.stagingKey, bytes);
  return {
    ...scope,
    scope,
    r2,
    bytes,
    presign,
    receipt: receipt!,
    confirm: { ...scope, key: presign.key },
  };
}

describe("media upload resource lifecycle", () => {
  it("shares official examples without per-account uploads while rejecting unlisted resources", async () => {
    const example = publicMediaAssets["/gpt-image-25/lamp-sketch.webp"]!;
    const first = await createTestUser();
    const second = await createTestUser();
    for (const account of [first, second]) {
      await expect(assertMediaResourceAccess(account.id, [example.url])).resolves.toBeUndefined();
      expect(
        await db.select().from(mediaUploads).where(eq(mediaUploads.userId, account.id)),
      ).toHaveLength(0);
    }
    await expect(readVerifiedImageDimensions(example.url)).resolves.toEqual({
      width: 1024,
      height: 1024,
    });
    for (const unlisted of [
      example.url.replace("lamp-sketch.webp", "unregistered.webp"),
      example.url.replace(example.sha256.slice(0, 16), "0000000000000000"),
      "https://img.berryon.art/users/someone-else/media-inputs/private.webp",
    ]) {
      await expect(
        assertMediaResourceAccess(first.id, [example.url, unlisted]),
      ).rejects.toMatchObject({ status: 403 });
    }
    await expect(
      assertMediaResourceAccess(first.id, [example.url.replace("img.berryon.art", "example.com")]),
    ).rejects.toMatchObject({ status: 400 });
  });
  it("rejects malformed and external resource URLs at admission", () => {
    for (const url of [
      "https://img.berryon.art/%ZZ",
      "https://example.com/image.png",
      "data:image/png;base64,AA==",
    ]) {
      expect(() => mediaResourceKey(url)).toThrow();
    }
  });
  it.each(["canvas", "mask", "marketing"] as const)(
    "confirms %s concurrently once, with real metadata",
    async (purpose) => {
      const f = await uploadFixture(purpose);
      expect(f.presign.uploadUrl).toContain("generation-staging/uploads/");
      expect(f.presign.uploadUrl).not.toContain(f.presign.key);
      await expect(assertMediaResourceAccess(f.userId, [f.presign.cdnUrl])).rejects.toMatchObject({
        status: 403,
      });
      const [first, second] = await Promise.all([
        confirmMediaUpload(f.confirm, f.r2),
        confirmMediaUpload(f.confirm, f.r2),
      ]);
      expect(second).toEqual(first);
      expect(first).toMatchObject({ width: 16, height: 8, fileSize: f.bytes.length });
      expect(f.r2.getUploadCalls()[0]?.cacheControl).toBe("public, max-age=31536000, immutable");
      await expect(
        assertMediaResourceAccess(f.userId, [
          first.r2Url.replace("img.berryon.art", "media.berryon.art"),
        ]),
      ).resolves.toBeUndefined();
      const [usage] = await db
        .select()
        .from(userStorageUsage)
        .where(eq(userStorageUsage.userId, f.userId));
      expect(usage).toMatchObject({ canvasUploadCount: 1, canvasUploadBytes: f.bytes.length });
      expect(await db.select().from(aiImages).where(eq(aiImages.userId, f.userId))).toHaveLength(
        purpose === "canvas" ? 1 : 0,
      );
      await expect(assertMediaResourceAccess(f.userId, [first.r2Url])).resolves.toBeUndefined();
      await expect(readVerifiedImageDimensions(first.r2Url)).resolves.toEqual({
        width: 16,
        height: 8,
      });
      const stranger = await createTestUser();
      await expect(assertMediaResourceAccess(stranger.id, [first.r2Url])).rejects.toMatchObject({
        status: 403,
      });
    },
  );
  it("rejects invalid bytes, stolen receipts and post-expiry confirmation without accounting", async () => {
    const f = await uploadFixture();
    const stranger = await createTestUser();
    await expect(
      confirmMediaUpload({ ...f.confirm, userId: stranger.id }, f.r2),
    ).rejects.toMatchObject({ status: 403 });
    f.r2.setObject(f.receipt.stagingKey, Buffer.from("not an image"));
    await expect(confirmMediaUpload(f.confirm, f.r2)).rejects.toThrow("supported image");
    await db
      .update(mediaUploads)
      .set({ createdAt: new Date(Date.now() - 2 * 86400000) })
      .where(eq(mediaUploads.id, f.receipt.id));
    await expect(confirmMediaUpload(f.confirm, f.r2)).rejects.toThrow("expired");
    expect(
      await db.select().from(userStorageUsage).where(eq(userStorageUsage.userId, f.userId)),
    ).toHaveLength(0);
  });
  it("cleans only abandoned uploads and retains receipts after a storage failure", async () => {
    const f = await uploadFixture();
    const confirmed = await uploadFixture();
    await confirmMediaUpload(confirmed.confirm, confirmed.r2);
    const later = new Date(Date.now() + 8 * 86400000);
    f.r2.setFailure(true);
    await expect(cleanupAbandonedMediaUploads(f.r2, later)).rejects.toThrow();
    expect(
      await db.select().from(mediaUploads).where(eq(mediaUploads.id, f.receipt.id)),
    ).toHaveLength(1);
    f.r2.setFailure(false);
    await cleanupAbandonedMediaUploads(f.r2, later);
    expect(
      await db.select().from(mediaUploads).where(eq(mediaUploads.id, f.receipt.id)),
    ).toHaveLength(0);
    expect(
      await db.select().from(mediaUploads).where(eq(mediaUploads.id, confirmed.receipt.id)),
    ).toHaveLength(1);
  });
});
