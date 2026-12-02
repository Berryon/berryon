import { Hono } from "hono";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { servicesMiddleware } from "../../middleware/services";
import { createMockServices } from "../../test/mocks";
import { createTestUser } from "../../test/setup";
import { teamsRoute } from "../teams";
import { assetsRoute } from ".";

const sessionState = vi.hoisted(() => ({ userId: null as string | null }));
vi.mock("../../lib/mock-session", () => ({
  getSessionOrMock: vi.fn(async () =>
    sessionState.userId ? { user: { id: sessionState.userId } } : null,
  ),
}));

type TeamBody = { success: boolean; data: { id: string } };

async function setup() {
  const owner = await createTestUser({ emailVerified: true });
  const editor = await createTestUser({ emailVerified: true });
  const viewer = await createTestUser({ emailVerified: true });
  const stranger = await createTestUser({ emailVerified: true });
  const services = createMockServices();
  const app = new Hono()
    .use("*", servicesMiddleware(services))
    .route("/teams", teamsRoute)
    .route("/assets", assetsRoute);
  const request = (path: string, body: Record<string, unknown> = {}) =>
    app.request(path, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });

  sessionState.userId = owner.id;
  const created = (await (
    await request("/teams/create", { name: "Scope team" })
  ).json()) as TeamBody;
  const teamId = created.data.id;
  for (const [userId, role] of [
    [editor.id, "editor"],
    [viewer.id, "viewer"],
  ] as const) {
    const response = await request("/teams/members/add", {
      teamId,
      email: `${userId}@example.com`,
      role,
    });
    // createTestUser emails are test-<id>@example.com; retry with the actual address.
    if (response.status === 404) {
      const { getDb } = await import("../../db");
      const { user } = await import("../../db/schema");
      const { eq } = await import("drizzle-orm");
      const [row] = await getDb()
        .select({ email: user.email })
        .from(user)
        .where(eq(user.id, userId));
      const retry = await request("/teams/members/add", { teamId, email: row?.email, role });
      expect(retry.status).toBe(200);
    } else {
      expect(response.status).toBe(200);
    }
  }
  return { owner, editor, viewer, stranger, teamId, services, app, request };
}

describe("team library scope", () => {
  beforeEach(() => {
    sessionState.userId = null;
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("only the owner can delete a team and its storage is released", async () => {
    const f = await setup();
    sessionState.userId = f.editor.id;
    const key = `assets/${f.editor.id}/delete-team.png`;
    f.services.r2Service.setHeadSize(key, 120);
    await f.request("/assets/presign/confirm", {
      teamId: f.teamId,
      key,
      filename: "delete-team.png",
      contentType: "image/png",
      fileSize: 120,
      width: 10,
      height: 10,
    });

    expect((await f.request("/teams/delete", { teamId: f.teamId })).status).toBe(403);
    sessionState.userId = f.viewer.id;
    expect((await f.request("/teams/delete", { teamId: f.teamId })).status).toBe(403);
    sessionState.userId = f.stranger.id;
    expect((await f.request("/teams/delete", { teamId: f.teamId })).status).toBe(404);

    const { getDb } = await import("../../db");
    const { userStorageUsage } = await import("../../db/schema");
    const { eq } = await import("drizzle-orm");
    const usageOf = () =>
      getDb().query.userStorageUsage.findFirst({
        where: eq(userStorageUsage.userId, f.editor.id),
      });
    const usageBefore = await usageOf();
    expect(usageBefore?.totalBytes ?? 0).toBeGreaterThanOrEqual(120);
    expect(usageBefore?.imageCount ?? 0).toBeGreaterThanOrEqual(1);

    sessionState.userId = f.owner.id;
    // A personal prompt asset must survive deleting the team.
    const personal = await f.request("/assets/create-prompt", {
      title: "Personal prompt",
      content: "keep me",
    });
    expect(personal.status).toBe(201);

    const deleted = await f.request("/teams/delete", { teamId: f.teamId });
    expect(deleted.status).toBe(200);
    expect(
      ((await deleted.json()) as { data: { deleted: boolean; assetCount: number } }).data,
    ).toEqual({
      deleted: true,
      assetCount: 1,
    });
    expect(f.services.r2Service.getDeleteCalls()).toContain(key);
    const usageAfter = await usageOf();
    expect(usageAfter?.totalBytes ?? 0).toBe((usageBefore?.totalBytes ?? 0) - 120);
    expect(usageAfter?.imageCount ?? 0).toBe((usageBefore?.imageCount ?? 0) - 1);
    const personalList = (await (await f.request("/assets/list", {})).json()) as {
      data: { items: Array<{ title: string }> };
    };
    expect(personalList.data.items.map((asset) => asset.title)).toContain("Personal prompt");
    const list = (await (await f.request("/teams/list", {})).json()) as {
      data: { items: Array<{ id: string }> };
    };
    expect(list.data.items).toHaveLength(0);
  });

  it("hides team folders and assets from non-members", async () => {
    const f = await setup();
    sessionState.userId = f.stranger.id;
    expect((await f.request("/assets/list", { teamId: f.teamId })).status).toBe(404);
    expect((await f.request("/assets/folders/list", { teamId: f.teamId })).status).toBe(404);
    expect((await f.request("/assets/folders/initialize", { teamId: f.teamId })).status).toBe(404);
  });

  it("lets viewers read but blocks every write", async () => {
    const f = await setup();
    sessionState.userId = f.editor.id;
    expect(
      (await f.request("/assets/folders/create", { teamId: f.teamId, name: "Shots" })).status,
    ).toBe(201);

    sessionState.userId = f.viewer.id;
    expect((await f.request("/assets/folders/list", { teamId: f.teamId })).status).toBe(200);
    expect((await f.request("/assets/list", { teamId: f.teamId })).status).toBe(200);
    expect(
      (await f.request("/assets/folders/create", { teamId: f.teamId, name: "Nope" })).status,
    ).toBe(403);
    expect(
      (
        await f.request("/assets/presign", {
          teamId: f.teamId,
          contentType: "image/png",
          fileSize: 100,
          filename: "a.png",
        })
      ).status,
    ).toBe(403);
  });

  it("keeps personal and team libraries separate", async () => {
    const f = await setup();
    sessionState.userId = f.editor.id;
    expect(
      (await f.request("/assets/folders/create", { teamId: f.teamId, name: "Team folder" })).status,
    ).toBe(201);
    expect((await f.request("/assets/folders/create", { name: "Personal folder" })).status).toBe(
      201,
    );

    const teamFolders = (await (
      await f.request("/assets/folders/list", { teamId: f.teamId })
    ).json()) as { data: Array<{ name: string }> };
    const personalFolders = (await (await f.request("/assets/folders/list", {})).json()) as {
      data: Array<{ name: string }>;
    };
    expect(teamFolders.data.map((folder) => folder.name)).toEqual(["Team folder"]);
    expect(personalFolders.data.map((folder) => folder.name)).toEqual(["Personal folder"]);
  });

  it("lets an editor move a team folder to another parent", async () => {
    const f = await setup();
    sessionState.userId = f.editor.id;
    const parent = (await (
      await f.request("/assets/folders/create", { teamId: f.teamId, name: "Parent" })
    ).json()) as { data: { id: string } };
    const child = (await (
      await f.request("/assets/folders/create", {
        teamId: f.teamId,
        name: "Child",
        parentId: parent.data.id,
      })
    ).json()) as { data: { id: string } };

    const moved = await f.request("/assets/folders/update", {
      teamId: f.teamId,
      folderId: child.data.id,
      parentId: null,
    });
    expect(moved.status).toBe(200);

    const folders = (await (
      await f.request("/assets/folders/list", { teamId: f.teamId })
    ).json()) as { data: Array<{ id: string; parentId: string | null }> };
    expect(folders.data.find((folder) => folder.id === child.data.id)?.parentId).toBeNull();
  });

  it("rejects team scope on personal-only legacy actions", async () => {
    const f = await setup();
    sessionState.userId = f.editor.id;
    const folder = (await (
      await f.request("/assets/folders/create", { teamId: f.teamId, name: "Legacy" })
    ).json()) as { data: { id: string } };

    const cases = [
      ["/assets/folders/delete-tree", { teamId: f.teamId, folderId: folder.data.id }],
      [
        "/assets/folders/copy",
        { teamId: f.teamId, folderId: folder.data.id, parentId: null, copyId: crypto.randomUUID() },
      ],
      [
        "/assets/copy",
        {
          teamId: f.teamId,
          assetId: crypto.randomUUID(),
          folderId: null,
          copyId: crypto.randomUUID(),
        },
      ],
      ["/assets/save-from-canvas", { teamId: f.teamId, aiImageId: crypto.randomUUID() }],
    ] as const;
    for (const [path, body] of cases) {
      expect((await f.request(path, body)).status, path).toBe(400);
    }
  });

  it("blocks viewer writes but lets viewers use team assets on their canvas", async () => {
    const f = await setup();
    sessionState.userId = f.editor.id;
    const key = `assets/${f.editor.id}/viewer-write.png`;
    f.services.r2Service.setHeadSize(key, 120);
    const confirmed = (await (
      await f.request("/assets/presign/confirm", {
        teamId: f.teamId,
        key,
        filename: "viewer-write.png",
        contentType: "image/png",
        fileSize: 120,
        width: 10,
        height: 10,
      })
    ).json()) as { data: { id: string } };
    const { createTestProject } = await import("../../test/setup");
    const project = await createTestProject(f.viewer.id);

    sessionState.userId = f.viewer.id;
    expect(
      (
        await f.request("/assets/update", {
          teamId: f.teamId,
          assetId: confirmed.data.id,
          isFavorite: true,
        })
      ).status,
    ).toBe(403);
    expect(
      (await f.request("/assets/delete", { teamId: f.teamId, assetIds: [confirmed.data.id] }))
        .status,
    ).toBe(403);
    // Read access includes using an asset on the viewer's own canvas; it does not change the
    // team library and the copy lands in the viewer's project.
    expect(
      (
        await f.request("/assets/copy-to-canvas", {
          teamId: f.teamId,
          assetId: confirmed.data.id,
          projectId: project.id,
        })
      ).status,
    ).toBe(201);
  });

  it("keeps team folders and assets unreachable through personal routes", async () => {
    const f = await setup();
    sessionState.userId = f.editor.id;
    const folder = (await (
      await f.request("/assets/folders/create", { teamId: f.teamId, name: "Shared shots" })
    ).json()) as { data: { id: string } };
    const key = `assets/${f.editor.id}/shared.png`;
    f.services.r2Service.setHeadSize(key, 120);
    const confirmed = (await (
      await f.request("/assets/presign/confirm", {
        teamId: f.teamId,
        key,
        filename: "shared.png",
        contentType: "image/png",
        fileSize: 120,
        width: 10,
        height: 10,
      })
    ).json()) as { data: { id: string } };

    expect((await f.request("/assets/folders/contents", { folderId: folder.data.id })).status).toBe(
      404,
    );
    expect(
      (
        await f.request("/assets/copy", {
          assetId: confirmed.data.id,
          folderId: null,
          copyId: crypto.randomUUID(),
        })
      ).status,
    ).toBe(404);

    // A personal tree delete must not touch the team folder even for its creator.
    const deletion = await f.request("/assets/folders/delete-tree", { folderId: folder.data.id });
    expect(deletion.status).toBe(200);
    const teamFolders = (await (
      await f.request("/assets/folders/list", { teamId: f.teamId })
    ).json()) as { data: Array<{ id: string }> };
    expect(teamFolders.data.map((entry) => entry.id)).toContain(folder.data.id);
  });

  it("uploads into the team library with the uploader's quota and lists it for members", async () => {
    const f = await setup();
    sessionState.userId = f.editor.id;
    const key = `assets/${f.editor.id}/team-upload.png`;
    f.services.r2Service.setHeadSize(key, 120);

    const presign = await f.request("/assets/presign", {
      teamId: f.teamId,
      contentType: "image/png",
      fileSize: 120,
      filename: "team.png",
    });
    expect(presign.status).toBe(200);

    const confirm = await f.request("/assets/presign/confirm", {
      teamId: f.teamId,
      key,
      filename: "team.png",
      contentType: "image/png",
      fileSize: 120,
      width: 20,
      height: 10,
    });
    expect(confirm.status).toBe(201);
    const confirmed = (await confirm.json()) as { data: { id: string } };

    const teamList = (await (await f.request("/assets/list", { teamId: f.teamId })).json()) as {
      data: { items: Array<{ id: string }> };
    };
    expect(teamList.data.items.map((asset) => asset.id)).toContain(confirmed.data.id);

    const personalList = (await (await f.request("/assets/list", {})).json()) as {
      data: { items: Array<{ id: string }> };
    };
    expect(personalList.data.items.map((asset) => asset.id)).not.toContain(confirmed.data.id);
  });
});
