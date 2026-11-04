import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "../../db";
import { assets, userStorageUsage } from "../../db/schema";
import { servicesMiddleware } from "../../middleware/services";
import { createMockServices } from "../../test/mocks";
import { createTestUser } from "../../test/setup";
import { crudRoute } from "./crud";

const session = vi.hoisted(() => ({ userId: null as string | null }));
vi.mock("../../lib/mock-session", () => ({
  getSessionOrMock: vi.fn(async () => (session.userId ? { user: { id: session.userId } } : null)),
}));

async function fixture() {
  const owner = await createTestUser();
  const foreign = await createTestUser();
  session.userId = owner.id;
  const [target, retained, other] = await db
    .insert(assets)
    .values([
      {
        userId: owner.id,
        type: "image",
        title: "Delete target",
        r2Key: `assets/${owner.id}/target.png`,
        thumbnailR2Key: `assets/${owner.id}/target-thumb.png`,
        fileSize: 100,
      },
      { userId: owner.id, type: "image", title: "Keep", fileSize: 200 },
      {
        userId: foreign.id,
        type: "image",
        title: "Private",
        r2Key: `assets/${foreign.id}/private.png`,
        fileSize: 500,
      },
    ])
    .returning();
  await db.insert(userStorageUsage).values({ userId: owner.id, totalBytes: 300, imageCount: 2 });
  const services = createMockServices();
  const app = new Hono().use("*", servicesMiddleware(services)).route("/assets", crudRoute);
  const remove = (assetIds: string[]) =>
    app.request("/assets/delete", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ assetIds }),
    });
  const usage = () =>
    db.query.userStorageUsage.findFirst({ where: eq(userStorageUsage.userId, owner.id) });
  return { owner, target, retained, other, services, remove, usage };
}

describe("POST /assets/delete storage integrity", () => {
  beforeEach(() => {
    session.userId = null;
  });

  it("deletes only owned media, counts actual rows, and releases usage once on retry", async () => {
    const { target, retained, other, services, remove, usage } = await fixture();
    const response = await remove([target.id, target.id, other.id, crypto.randomUUID()]);
    expect(await response.json()).toEqual({ success: true, data: { deleted: 1 } });
    expect(services.r2Service.getDeleteCalls()).toEqual([target.thumbnailR2Key, target.r2Key]);
    expect(await db.query.assets.findFirst({ where: eq(assets.id, target.id) })).toBeUndefined();
    expect(await db.query.assets.findFirst({ where: eq(assets.id, retained.id) })).toEqual(
      retained,
    );
    expect(await db.query.assets.findFirst({ where: eq(assets.id, other.id) })).toEqual(other);
    expect(await usage()).toMatchObject({ totalBytes: 200, imageCount: 1 });
    expect(await (await remove([target.id])).json()).toEqual({
      success: true,
      data: { deleted: 0 },
    });
    expect(await usage()).toMatchObject({ totalBytes: 200, imageCount: 1 });
  });

  it("releases audio bytes when deleting an audio asset", async () => {
    const { owner, services, remove, usage } = await fixture();
    const [audio] = await db
      .insert(assets)
      .values({
        userId: owner.id,
        type: "audio",
        title: "Voiceover",
        r2Key: `assets/${owner.id}/voice.mp3`,
        mimeType: "audio/mpeg",
        duration: 8,
        fileSize: 40,
      })
      .returning();
    await db
      .update(userStorageUsage)
      .set({ totalBytes: 340 })
      .where(eq(userStorageUsage.userId, owner.id));
    expect(await (await remove([audio.id])).json()).toEqual({
      success: true,
      data: { deleted: 1 },
    });
    expect(services.r2Service.getDeleteCalls()).toEqual([audio.r2Key]);
    expect(await db.query.assets.findFirst({ where: eq(assets.id, audio.id) })).toBeUndefined();
    expect(await usage()).toMatchObject({ totalBytes: 300, imageCount: 2 });
  });

  it("keeps the record and accounting on an object-store failure so deletion can be retried", async () => {
    const { target, services, remove, usage } = await fixture();
    services.r2Service.setFailure(true, "storage unavailable");
    expect((await remove([target.id])).status).toBe(500);
    expect(await db.query.assets.findFirst({ where: eq(assets.id, target.id) })).toEqual(target);
    expect(await usage()).toMatchObject({ totalBytes: 300, imageCount: 2 });
    services.r2Service.setFailure(false);
    expect((await remove([target.id])).status).toBe(200);
    expect(await usage()).toMatchObject({ totalBytes: 200, imageCount: 1 });
  });

  it("does not claim media was deleted while storage is unconfigured", async () => {
    const { target, services, remove, usage } = await fixture();
    services.r2Service.setConfigured(false);
    expect((await remove([target.id])).status).toBe(503);
    expect(services.r2Service.getDeleteCalls()).toEqual([]);
    expect(await db.query.assets.findFirst({ where: eq(assets.id, target.id) })).toEqual(target);
    expect(await usage()).toMatchObject({ totalBytes: 300, imageCount: 2 });
  });

  it("releases storage once when two requests finish deleting the same objects", async () => {
    const { target, services, remove, usage } = await fixture();
    let release!: () => void;
    const waiting = new Promise<void>((resolve) => {
      release = resolve;
    });
    let arrivals = 0;
    vi.spyOn(services.r2Service, "delete").mockImplementation(async (key) => {
      if (key !== target.r2Key) return;
      arrivals++;
      if (arrivals === 2) release();
      await waiting;
    });
    const responses = await Promise.all([remove([target.id]), remove([target.id])]);
    const bodies = await Promise.all(
      responses.map((response) => response.json() as Promise<{ data: { deleted: number } }>),
    );
    expect(bodies.map((body) => body.data.deleted).sort()).toEqual([0, 1]);
    expect(await usage()).toMatchObject({ totalBytes: 200, imageCount: 1 });
  });

  it("does not touch storage or records without authentication", async () => {
    const { target, services, remove, usage } = await fixture();
    session.userId = null;
    expect((await remove([target.id])).status).toBe(401);
    expect(services.r2Service.getDeleteCalls()).toEqual([]);
    expect(await db.query.assets.findFirst({ where: eq(assets.id, target.id) })).toEqual(target);
    expect(await usage()).toMatchObject({ totalBytes: 300, imageCount: 2 });
  });

  it("does not delete replacement media when an older object deletion finishes late", async () => {
    const { target, services, remove, usage } = await fixture();
    const replacementKey = `${target.r2Key}-replacement`;
    const removeObject = vi.spyOn(services.r2Service, "delete").mockImplementation(async (key) => {
      if (key !== target.r2Key) return;
      await db.update(assets).set({ r2Key: replacementKey }).where(eq(assets.id, target.id));
    });
    expect(await (await remove([target.id])).json()).toEqual({
      success: true,
      data: { deleted: 0 },
    });
    expect(await db.query.assets.findFirst({ where: eq(assets.id, target.id) })).toMatchObject({
      r2Key: replacementKey,
    });
    expect(removeObject).not.toHaveBeenCalledWith(replacementKey);
    expect(await usage()).toMatchObject({ totalBytes: 300, imageCount: 2 });
  });
});
