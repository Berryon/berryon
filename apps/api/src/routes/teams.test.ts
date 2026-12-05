import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "../db";
import { assets, teamMembers, teams, userStorageUsage } from "../db/schema";
import { servicesMiddleware } from "../middleware/services";
import { createMockServices } from "../test/mocks";
import { createTestUser } from "../test/setup";
import { teamsRoute } from "./teams";

const sessionState = vi.hoisted(() => ({
  userId: null as string | null,
}));

vi.mock("../lib/mock-session", () => ({
  getSessionOrMock: vi.fn().mockImplementation(async () => {
    if (!sessionState.userId) return null;
    return {
      user: {
        id: sessionState.userId,
        name: "Test User",
        email: `${sessionState.userId}@example.com`,
      },
      session: { id: `test-session-${sessionState.userId}` },
    };
  }),
}));

function createTestApp(services = createMockServices()) {
  const app = new Hono();
  app.use("*", servicesMiddleware(services));
  app.route("/api/teams", teamsRoute);
  return app;
}

function request(path: string, body: Record<string, unknown> = {}) {
  return createTestApp().request(`/api/teams${path}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

type TeamBody = {
  success: boolean;
  data: {
    id: string;
    name: string;
    ownerUserId: string;
    role: string;
    memberCount: number;
  };
};

type TeamListBody = {
  success: boolean;
  data: { items: TeamBody["data"][] };
};

type MemberListBody = {
  success: boolean;
  data: { items: Array<{ userId: string; email: string; role: string }>; role: string };
};

describe("team routes", () => {
  beforeEach(() => {
    sessionState.userId = null;
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("requires a session for every team action", async () => {
    const teamId = crypto.randomUUID();
    const cases: Array<[string, Record<string, unknown>]> = [
      ["/list", {}],
      ["/create", { name: "Team" }],
      ["/members/list", { teamId }],
      ["/members/add", { teamId, email: "a@example.com", role: "viewer" }],
      ["/members/remove", { teamId, userId: "someone" }],
    ];
    for (const [path, body] of cases) {
      expect((await request(path, body)).status).toBe(401);
    }
  });

  it("creates a team with the caller as owner and lists it", async () => {
    const owner = await createTestUser();
    sessionState.userId = owner.id;

    const created = await request("/create", { name: "  Studio team  " });
    expect(created.status).toBe(200);
    const createdJson = (await created.json()) as TeamBody;
    expect(createdJson.data).toMatchObject({
      name: "Studio team",
      ownerUserId: owner.id,
      role: "owner",
      memberCount: 1,
    });

    const listed = await request("/list", {});
    expect(listed.status).toBe(200);
    const listedJson = (await listed.json()) as TeamListBody;
    expect(listedJson.data.items.map((team) => team.id)).toContain(createdJson.data.id);
  });

  it("lets the owner invite a viewer and lists members for both", async () => {
    const owner = await createTestUser({ emailVerified: true });
    const viewer = await createTestUser({ emailVerified: true });
    sessionState.userId = owner.id;
    const created = (await (await request("/create", { name: "Shared team" })).json()) as TeamBody;

    const added = await request("/members/add", {
      teamId: created.data.id,
      email: viewer.email,
      role: "viewer",
    });
    expect(added.status).toBe(200);
    const addedJson = (await added.json()) as { data: { userId: string; role: string } };
    expect(addedJson.data).toEqual(expect.objectContaining({ userId: viewer.id, role: "viewer" }));

    const ownerList = (await (
      await request("/members/list", { teamId: created.data.id })
    ).json()) as MemberListBody;
    expect(ownerList.data.role).toBe("owner");
    expect(ownerList.data.items).toHaveLength(2);
    expect(ownerList.data.items.map((member) => member.userId).sort()).toEqual(
      [owner.id, viewer.id].sort(),
    );

    sessionState.userId = viewer.id;
    const viewerList = await request("/members/list", { teamId: created.data.id });
    expect(viewerList.status).toBe(200);
    expect(((await viewerList.json()) as MemberListBody).data.role).toBe("viewer");
  });

  it("forbids non-owners from inviting or removing members", async () => {
    const owner = await createTestUser({ emailVerified: true });
    const editor = await createTestUser({ emailVerified: true });
    const extra = await createTestUser({ emailVerified: true });
    sessionState.userId = owner.id;
    const created = (await (await request("/create", { name: "Role team" })).json()) as TeamBody;
    await request("/members/add", {
      teamId: created.data.id,
      email: editor.email,
      role: "editor",
    });

    sessionState.userId = editor.id;
    const inviteAsEditor = await request("/members/add", {
      teamId: created.data.id,
      email: extra.email,
      role: "viewer",
    });
    expect(inviteAsEditor.status).toBe(403);
    const removeAsEditor = await request("/members/remove", {
      teamId: created.data.id,
      userId: extra.id,
    });
    expect(removeAsEditor.status).toBe(403);
  });

  it("removes a member but refuses to remove the owner", async () => {
    const owner = await createTestUser({ emailVerified: true });
    const viewer = await createTestUser({ emailVerified: true });
    sessionState.userId = owner.id;
    const created = (await (await request("/create", { name: "Removal team" })).json()) as TeamBody;
    await request("/members/add", {
      teamId: created.data.id,
      email: viewer.email,
      role: "viewer",
    });

    const removed = await request("/members/remove", {
      teamId: created.data.id,
      userId: viewer.id,
    });
    expect(removed.status).toBe(200);
    expect(((await removed.json()) as { data: { removed: boolean } }).data.removed).toBe(true);

    const removeOwner = await request("/members/remove", {
      teamId: created.data.id,
      userId: owner.id,
    });
    expect(removeOwner.status).toBe(409);

    const afterList = (await (
      await request("/members/list", { teamId: created.data.id })
    ).json()) as MemberListBody;
    expect(afterList.data.items).toHaveLength(1);
  });

  it("rejects unknown, unverified, and duplicate invites", async () => {
    const owner = await createTestUser({ emailVerified: true });
    const viewer = await createTestUser({ emailVerified: true });
    const unverified = await createTestUser({ emailVerified: false });
    sessionState.userId = owner.id;
    const created = (await (
      await request("/create", { name: "Duplicate team" })
    ).json()) as TeamBody;

    const unknown = await request("/members/add", {
      teamId: created.data.id,
      email: "nobody@example.com",
      role: "viewer",
    });
    expect(unknown.status).toBe(404);

    const unverifiedInvite = await request("/members/add", {
      teamId: created.data.id,
      email: unverified.email,
      role: "viewer",
    });
    expect(unverifiedInvite.status).toBe(404);

    const first = await request("/members/add", {
      teamId: created.data.id,
      email: viewer.email,
      role: "viewer",
    });
    expect(first.status).toBe(200);
    const duplicate = await request("/members/add", {
      teamId: created.data.id,
      email: viewer.email,
      role: "editor",
    });
    expect(duplicate.status).toBe(409);
  });

  it("enforces the owned-team limit", async () => {
    const owner = await createTestUser();
    sessionState.userId = owner.id;
    for (let index = 0; index < 10; index += 1) {
      const response = await request("/create", { name: `Team ${index}` });
      expect(response.status).toBe(200);
    }
    const overLimit = await request("/create", { name: "Too many" });
    expect(overLimit.status).toBe(409);
  });

  it("hides teams from non-members", async () => {
    const owner = await createTestUser();
    const stranger = await createTestUser();
    sessionState.userId = owner.id;
    const created = (await (await request("/create", { name: "Private team" })).json()) as TeamBody;

    sessionState.userId = stranger.id;
    expect((await request("/members/list", { teamId: created.data.id })).status).toBe(404);
    const list = (await (await request("/list", {})).json()) as TeamListBody;
    expect(list.data.items).toHaveLength(0);
  });

  async function deleteFixture() {
    const owner = await createTestUser();
    const editor = await createTestUser();
    sessionState.userId = owner.id;
    const created = (await (await request("/create", { name: "Delete team" })).json()) as TeamBody;
    const teamId = created.data.id;
    await db.insert(teamMembers).values({ teamId, userId: editor.id, role: "editor" });
    const [image, audio] = await db
      .insert(assets)
      .values([
        {
          userId: owner.id,
          teamId,
          type: "image",
          title: "Team image",
          r2Key: `assets/${owner.id}/team-image.png`,
          thumbnailR2Key: `assets/${owner.id}/team-image-thumb.png`,
          fileSize: 300,
        },
        {
          userId: editor.id,
          teamId,
          type: "audio",
          title: "Team voice",
          r2Key: `assets/${editor.id}/team-voice.mp3`,
          thumbnailR2Key: `assets/${editor.id}/team-voice-thumb.jpg`,
          mimeType: "audio/mpeg",
          duration: 9,
          fileSize: 120,
        },
      ])
      .returning();
    // Owner also keeps 50 personal prompt bytes; the editor's only usage is the team audio.
    await db.insert(userStorageUsage).values([
      { userId: owner.id, totalBytes: 350, imageCount: 1, promptCount: 1 },
      { userId: editor.id, totalBytes: 120 },
    ]);
    const services = createMockServices();
    const app = createTestApp(services);
    const removeTeam = () =>
      app.request("/api/teams/delete", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ teamId }),
      });
    const usage = (userId: string) =>
      db.query.userStorageUsage.findFirst({ where: eq(userStorageUsage.userId, userId) });
    return { owner, editor, teamId, image, audio, services, app, removeTeam, usage };
  }

  it("deletes a team with image and audio assets and reclaims every uploader's bytes", async () => {
    const f = await deleteFixture();
    const response = await f.removeTeam();
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      success: true,
      data: { deleted: true, assetCount: 2 },
    });

    // The team image (300) is released from the owner; their personal 50 prompt bytes remain.
    expect(await f.usage(f.owner.id)).toMatchObject({
      totalBytes: 50,
      imageCount: 0,
      videoCount: 0,
      promptCount: 1,
    });
    // The audio uploader keeps no residual bytes and never underflows.
    const editorUsage = await f.usage(f.editor.id);
    expect(editorUsage).toMatchObject({
      totalBytes: 0,
      imageCount: 0,
      videoCount: 0,
      promptCount: 0,
    });
    expect(editorUsage!.totalBytes).toBeGreaterThanOrEqual(0);

    expect(await db.select().from(assets).where(eq(assets.teamId, f.teamId))).toEqual([]);
    expect(await db.select().from(teamMembers).where(eq(teamMembers.teamId, f.teamId))).toEqual([]);
    expect(await db.query.teams.findFirst({ where: eq(teams.id, f.teamId) })).toBeUndefined();

    expect(f.services.r2Service.getDeleteCalls().sort()).toEqual(
      [f.image.r2Key!, f.image.thumbnailR2Key!, f.audio.r2Key!, f.audio.thumbnailR2Key!].sort(),
    );
    expect(await f.usage(f.owner.id)).toMatchObject({ totalBytes: 50 });
    expect(await f.usage(f.editor.id)).toMatchObject({ totalBytes: 0 });
  });

  it("forbids editor and viewer members from deleting the team", async () => {
    const f = await deleteFixture();
    const viewer = await createTestUser();
    await db.insert(teamMembers).values({ teamId: f.teamId, userId: viewer.id, role: "viewer" });
    const editorRequest = (userId: string) => {
      sessionState.userId = userId;
      return f.removeTeam();
    };

    expect((await editorRequest(f.editor.id)).status).toBe(403);
    expect((await editorRequest(viewer.id)).status).toBe(403);
    expect((await editorRequest("stranger-not-a-member")).status).toBe(404);
    expect(await f.usage(f.owner.id)).toMatchObject({ totalBytes: 350 });
    expect(await f.usage(f.editor.id)).toMatchObject({ totalBytes: 120 });
    expect(f.services.r2Service.getDeleteCalls()).toEqual([]);
    expect(await db.query.teams.findFirst({ where: eq(teams.id, f.teamId) })).toBeDefined();
  });

  it("releases storage once for repeated and racing team deletions", async () => {
    const f = await deleteFixture();
    const responses = await Promise.all([f.removeTeam(), f.removeTeam()]);
    expect(responses.map(({ status }) => status).sort()).toEqual([200, 404]);
    expect(await f.usage(f.owner.id)).toMatchObject({ totalBytes: 50, imageCount: 0 });
    expect(await f.usage(f.editor.id)).toMatchObject({ totalBytes: 0 });
    expect(f.services.r2Service.getDeleteCalls()).toHaveLength(4);
    const repeated = await f.removeTeam();
    expect(repeated.status).toBe(404);
    expect(f.services.r2Service.getDeleteCalls()).toHaveLength(4);
    expect(await f.usage(f.editor.id)).toMatchObject({ totalBytes: 0 });
  });
});
