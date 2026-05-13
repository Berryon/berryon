import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "../../db";
import { exploreWorks, user as userTable } from "../../db/schema";
import { cleanupDatabase, createTestProject, createTestUser } from "../../test/setup";
import { seedExploreWork } from "../explore/explore-test-helpers";

let currentSessionUserId: string | null = null;
let profilesRoute = new Hono();

vi.mock("../../lib/mock-session", () => ({
  getSessionOrMock: vi.fn().mockImplementation(async () => {
    if (!currentSessionUserId) {
      return null;
    }

    return {
      user: {
        id: currentSessionUserId,
        name: "Test User",
        email: `${currentSessionUserId}@example.com`,
      },
      session: { id: `test-session-${currentSessionUserId}` },
    };
  }),
  isMockSessionEnabled: vi.fn().mockReturnValue(false),
}));

function createTestApp() {
  const app = new Hono();
  app.route("/api/profiles", profilesRoute);
  return app;
}

async function loadProfilesRoute() {
  const routeModulePath = "./index";

  try {
    const routeModule = (await import(routeModulePath)) as { default: typeof profilesRoute };
    profilesRoute = routeModule.default;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const isMissingProfilesRoute =
      message.includes("Cannot find module './index'") ||
      message.includes("Failed to load url ./index");

    if (!isMissingProfilesRoute) {
      throw error;
    }

    profilesRoute = new Hono();
  }
}

async function setPublicProfile(
  userId: string,
  values: { handle: string; bio?: string | null; website?: string | null },
) {
  await getDb()
    .update(userTable)
    .set({
      handle: values.handle,
      bio: values.bio ?? null,
      website: values.website ?? null,
      updatedAt: new Date(),
    })
    .where(eq(userTable.id, userId));
}

describe("profiles routes", () => {
  beforeAll(async () => {
    await loadProfilesRoute();
  });

  beforeEach(async () => {
    currentSessionUserId = null;
    await cleanupDatabase();
  });

  it("rejects reserved handles", async () => {
    currentSessionUserId = `profile-update-user-${randomUUID()}`;
    await createTestUser({ id: currentSessionUserId, credits: 1000 });

    const res = await createTestApp().request("/api/profiles/update", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ handle: "admin" }),
    });

    expect(res.status).toBe(400);
  });

  it("rejects duplicate handles after normalization", async () => {
    const ownerId = `profile-owner-${randomUUID()}`;
    const other = await createTestUser({ credits: 1000 });
    await setPublicProfile(other.id, { handle: "taken_handle" });
    currentSessionUserId = ownerId;
    await createTestUser({ id: ownerId, credits: 1000 });

    const res = await createTestApp().request("/api/profiles/update", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ handle: " Taken_Handle " }),
    });

    expect(res.status).toBe(409);
    const json: any = await res.json();
    expect(json.success).toBe(false);
    expect(json.error.code).toBe("CONFLICT");
  });

  it("rejects non-web profile website URLs", async () => {
    currentSessionUserId = `profile-update-user-${randomUUID()}`;
    await createTestUser({ id: currentSessionUserId, credits: 1000 });

    const res = await createTestApp().request("/api/profiles/update", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ handle: "safe_handle", website: "javascript:alert(1)" }),
    });

    expect(res.status).toBe(400);
  });

  it("returns public profile fields and public posts only", async () => {
    const profileUser = await createTestUser({ credits: 1000, name: "Profile Owner" });
    await setPublicProfile(profileUser.id, {
      handle: "profile_owner",
      bio: "Portfolio bio",
      website: "https://example.com",
    });
    const project = await createTestProject(profileUser.id);
    const visible = await seedExploreWork({
      userId: profileUser.id,
      projectId: project.id,
      title: "Visible Work",
    });
    const privateWork = await seedExploreWork({
      userId: profileUser.id,
      projectId: project.id,
      title: "Private Work",
      isPublic: false,
    });
    const deletedWork = await seedExploreWork({
      userId: profileUser.id,
      projectId: project.id,
      title: "Deleted Work",
      deletedAt: new Date("2026-05-12T10:00:00.000Z"),
    });

    const res = await createTestApp().request("/api/profiles/detail", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ handle: "profile_owner", size: 20 }),
    });

    expect(res.status).toBe(200);
    const json: any = await res.json();
    expect(json.success).toBe(true);
    expect(json.data).toMatchObject({
      id: profileUser.id,
      handle: "profile_owner",
      name: "Profile Owner",
      bio: "Portfolio bio",
      website: "https://example.com",
      postCount: 1,
      isOwner: false,
      nextCursor: null,
    });
    expect(json.data.email).toBeUndefined();
    expect(json.data.credits).toBeUndefined();
    expect(json.data.works).toHaveLength(1);
    expect(json.data.works[0]).toMatchObject({
      id: visible.workId,
      title: "Visible Work",
      coverUrl: visible.imageUrl,
      mediaCount: 1,
      author: {
        id: profileUser.id,
        name: "Profile Owner",
      },
    });
    expect(json.data.works[0].projectId).toBeUndefined();
    expect(json.data.works.some((work: any) => work.id === privateWork.workId)).toBe(false);
    expect(json.data.works.some((work: any) => work.id === deletedWork.workId)).toBe(false);
  });

  it("excludes deleted posts even for the owner", async () => {
    currentSessionUserId = `profile-owner-${randomUUID()}`;
    const profileUser = await createTestUser({ id: currentSessionUserId, credits: 1000 });
    await setPublicProfile(profileUser.id, { handle: "owner_posts" });
    const project = await createTestProject(profileUser.id);
    const visible = await seedExploreWork({ userId: profileUser.id, projectId: project.id });
    const deleted = await seedExploreWork({
      userId: profileUser.id,
      projectId: project.id,
      title: "Owner Deleted Work",
      deletedAt: new Date("2026-05-12T10:00:00.000Z"),
    });

    const res = await createTestApp().request("/api/profiles/detail", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ handle: "owner_posts", size: 20 }),
    });

    expect(res.status).toBe(200);
    const json: any = await res.json();
    expect(json.data.isOwner).toBe(true);
    expect(json.data.works.map((work: any) => work.id)).toEqual([visible.workId]);

    const [deletedRow] = await getDb()
      .select({ deletedAt: exploreWorks.deletedAt })
      .from(exploreWorks)
      .where(eq(exploreWorks.id, deleted.workId));
    expect(deletedRow?.deletedAt).toBeInstanceOf(Date);
  });
});
