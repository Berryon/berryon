import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "../db";
import { projectFolders, projects } from "../db/schema";
import { createTestProject, createTestUser } from "../test/setup";
import { projectFoldersRoute } from "./project-folders";
import projectsRoute from "./projects";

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

function createTestApp() {
  const app = new Hono();
  app.route("/api/project-folders", projectFoldersRoute);
  app.route("/api/projects", projectsRoute);
  return app;
}

function post(path: string, body?: Record<string, unknown>) {
  return createTestApp().request(`/api/project-folders${path}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

interface FolderRecord {
  id: string;
  name: string;
  parentId: string | null;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

interface FolderListBody {
  success: boolean;
  data: FolderRecord[];
}

interface FolderBody {
  success: boolean;
  data: FolderRecord;
}

interface FolderDeleteBody {
  success: boolean;
  data: { deletedFolderCount: number; movedProjectCount: number };
}

async function createFolder(
  ownerId: string,
  overrides: { name?: string; parentId?: string | null; sortOrder?: number } = {},
) {
  const [folder] = await db
    .insert(projectFolders)
    .values({
      userId: ownerId,
      name: overrides.name ?? "Folder",
      parentId: overrides.parentId ?? null,
      sortOrder: overrides.sortOrder ?? 0,
    })
    .returning();
  return folder;
}

async function createProjectInFolder(ownerId: string, folderId: string | null, name: string) {
  const project = await createTestProject(ownerId, { name });
  await db.update(projects).set({ folderId }).where(eq(projects.id, project.id));
  return project;
}

interface ProjectListTestResponse {
  success: boolean;
  data: {
    projects: Array<{
      id: string;
      name: string;
      description: string | null;
      folderId?: string | null;
      images: Array<Record<string, unknown>>;
      [key: string]: unknown;
    }>;
    pagination: { page: number; limit: number; total: number };
  };
}

async function createListProject(
  ownerId: string,
  fields: { name: string; folderId?: string | null; createdAt?: Date; updatedAt?: Date },
) {
  const project = await createTestProject(ownerId, { name: fields.name });
  if (
    fields.folderId !== undefined ||
    fields.createdAt !== undefined ||
    fields.updatedAt !== undefined
  ) {
    await db
      .update(projects)
      .set({
        ...(fields.folderId !== undefined ? { folderId: fields.folderId } : {}),
        ...(fields.createdAt ? { createdAt: fields.createdAt } : {}),
        ...(fields.updatedAt ? { updatedAt: fields.updatedAt } : {}),
      })
      .where(eq(projects.id, project.id));
  }
  return project;
}

async function listProjectData(body: Record<string, unknown>) {
  const response = await createTestApp().request("/api/projects/list", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  expect(response.status).toBe(200);
  return (await response.json()) as ProjectListTestResponse;
}

describe("project folders routes", () => {
  beforeEach(() => {
    sessionState.userId = null;
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("requires a session for every folder action", async () => {
    const id = crypto.randomUUID();
    const cases: Array<[string, Record<string, unknown>]> = [
      ["/list", {}],
      ["/create", { name: "Folder" }],
      ["/update", { id }],
      ["/delete", { id }],
    ];
    for (const [path, body] of cases) {
      const response = await post(path, body);
      expect(response.status).toBe(401);
    }
  });

  it("lists only the owner's folders ordered by sortOrder, name, and id", async () => {
    const owner = await createTestUser();
    const other = await createTestUser();
    const zulu = await createFolder(owner.id, { name: "Zulu", sortOrder: 0 });
    const alpha = await createFolder(owner.id, { name: "Alpha", sortOrder: 2 });
    const beta = await createFolder(owner.id, { name: "Beta", sortOrder: 2 });
    await createFolder(other.id, { name: "Foreign", sortOrder: 0 });
    sessionState.userId = owner.id;

    const response = await post("/list");
    expect(response.status).toBe(200);
    const json = (await response.json()) as FolderListBody;
    expect(json.success).toBe(true);
    expect(json.data.map((folder) => folder.id)).toEqual([zulu.id, alpha.id, beta.id]);
    expect(json.data.map((folder) => folder.name)).toEqual(["Zulu", "Alpha", "Beta"]);
    expect(json.data[0]).toMatchObject({ parentId: null, sortOrder: 0 });
  });

  it("creates root and nested folders for the owner", async () => {
    const owner = await createTestUser();
    sessionState.userId = owner.id;

    const rootResponse = await post("/create", { name: "  Root  " });
    expect(rootResponse.status).toBe(201);
    const root = (await rootResponse.json()) as FolderBody;
    expect(root.data).toMatchObject({ name: "Root", parentId: null, sortOrder: 0 });

    const childResponse = await post("/create", { name: "Child", parentId: root.data.id });
    expect(childResponse.status).toBe(201);
    const child = (await childResponse.json()) as FolderBody;
    expect(child.data).toMatchObject({ name: "Child", parentId: root.data.id });

    const nullParentResponse = await post("/create", { name: "Null parent", parentId: null });
    expect(nullParentResponse.status).toBe(201);
    expect(((await nullParentResponse.json()) as FolderBody).data.parentId).toBeNull();

    const stored = await db
      .select()
      .from(projectFolders)
      .where(eq(projectFolders.userId, owner.id));
    expect(stored).toHaveLength(3);
  });

  it("rejects invalid names, malformed ids, and unknown or foreign parents on create", async () => {
    const owner = await createTestUser();
    const other = await createTestUser();
    const foreign = await createFolder(other.id, { name: "Foreign" });
    sessionState.userId = owner.id;

    expect((await post("/create", { name: "" })).status).toBe(400);
    expect((await post("/create", { name: "   " })).status).toBe(400);
    expect((await post("/create", { name: "x".repeat(101) })).status).toBe(400);
    expect((await post("/create", { name: "Child", parentId: "not-a-uuid" })).status).toBe(400);
    expect((await post("/create", { name: "Child", parentId: foreign.id })).status).toBe(404);
    expect((await post("/create", { name: "Child", parentId: crypto.randomUUID() })).status).toBe(
      404,
    );

    const stored = await db
      .select()
      .from(projectFolders)
      .where(eq(projectFolders.userId, owner.id));
    expect(stored).toEqual([]);
  });

  it("renames, reorders, and moves folders while rejecting cycles and foreign targets", async () => {
    const owner = await createTestUser();
    const other = await createTestUser();
    const root = await createFolder(owner.id, { name: "Root" });
    const child = await createFolder(owner.id, { name: "Child", parentId: root.id });
    const grandchild = await createFolder(owner.id, { name: "Grandchild", parentId: child.id });
    const otherRoot = await createFolder(owner.id, { name: "Other root" });
    const foreign = await createFolder(other.id, { name: "Foreign" });
    sessionState.userId = owner.id;

    const renamedResponse = await post("/update", {
      id: child.id,
      name: "Renamed",
      sortOrder: 7,
    });
    expect(renamedResponse.status).toBe(200);
    expect(((await renamedResponse.json()) as FolderBody).data).toMatchObject({
      id: child.id,
      name: "Renamed",
      parentId: root.id,
      sortOrder: 7,
    });

    // Moving a folder under itself or one of its descendants is rejected.
    expect((await post("/update", { id: root.id, parentId: root.id })).status).toBe(400);
    expect((await post("/update", { id: root.id, parentId: grandchild.id })).status).toBe(400);
    expect((await post("/update", { id: child.id, parentId: grandchild.id })).status).toBe(400);
    const [unchanged] = await db
      .select()
      .from(projectFolders)
      .where(eq(projectFolders.id, root.id));
    expect(unchanged.parentId).toBeNull();

    expect((await post("/update", { id: root.id, parentId: foreign.id })).status).toBe(404);
    expect((await post("/update", { id: root.id, parentId: crypto.randomUUID() })).status).toBe(
      404,
    );
    expect((await post("/update", { id: foreign.id, name: "Hijack" })).status).toBe(404);
    expect((await post("/update", { id: crypto.randomUUID(), name: "Missing" })).status).toBe(404);
    expect((await post("/update", { id: root.id, sortOrder: -1 })).status).toBe(400);

    const movedResponse = await post("/update", { id: child.id, parentId: otherRoot.id });
    expect(movedResponse.status).toBe(200);
    expect(((await movedResponse.json()) as FolderBody).data.parentId).toBe(otherRoot.id);

    const toRootResponse = await post("/update", { id: child.id, parentId: null });
    expect(toRootResponse.status).toBe(200);
    expect(((await toRootResponse.json()) as FolderBody).data.parentId).toBeNull();
  });

  it("recursively deletes a folder tree and moves its projects to unfiled", async () => {
    const owner = await createTestUser();
    const other = await createTestUser();
    const root = await createFolder(owner.id, { name: "Root" });
    const child = await createFolder(owner.id, { name: "Child", parentId: root.id });
    const grandchild = await createFolder(owner.id, { name: "Grandchild", parentId: child.id });
    const sibling = await createFolder(owner.id, { name: "Sibling" });
    const rootProject = await createProjectInFolder(owner.id, root.id, "Root project");
    const childProject = await createProjectInFolder(owner.id, child.id, "Child project");
    const grandchildProject = await createProjectInFolder(
      owner.id,
      grandchild.id,
      "Grandchild project",
    );
    const unfiledProject = await createProjectInFolder(owner.id, null, "Unfiled project");
    const siblingProject = await createProjectInFolder(owner.id, sibling.id, "Sibling project");
    const foreignFolder = await createFolder(other.id, { name: "Foreign" });
    const foreignProject = await createProjectInFolder(
      other.id,
      foreignFolder.id,
      "Foreign project",
    );
    const before = new Map(
      (await db.select().from(projects)).map((project) => [project.id, project]),
    );
    sessionState.userId = owner.id;

    const response = await post("/delete", { id: root.id });
    expect(response.status).toBe(200);
    const result = (await response.json()) as FolderDeleteBody;
    expect(result.data).toEqual({ deletedFolderCount: 3, movedProjectCount: 3 });

    const remainingFolders = await db
      .select()
      .from(projectFolders)
      .where(eq(projectFolders.userId, owner.id));
    expect(remainingFolders.map((folder) => folder.id)).toEqual([sibling.id]);

    const ownerProjects = await db.select().from(projects).where(eq(projects.userId, owner.id));
    expect(ownerProjects).toHaveLength(5);
    const byId = new Map(ownerProjects.map((project) => [project.id, project]));
    for (const moved of [rootProject, childProject, grandchildProject]) {
      const project = byId.get(moved.id);
      expect(project?.folderId).toBeNull();
      expect(project?.deletedAt).toBeNull();
      expect(project?.updatedAt.getTime()).toBeGreaterThanOrEqual(
        before.get(moved.id)!.updatedAt.getTime(),
      );
    }
    // Projects outside the deleted tree keep their assignment and timestamps.
    expect(byId.get(unfiledProject.id)?.folderId).toBeNull();
    expect(byId.get(unfiledProject.id)?.updatedAt.getTime()).toBe(
      before.get(unfiledProject.id)!.updatedAt.getTime(),
    );
    expect(byId.get(siblingProject.id)?.folderId).toBe(sibling.id);
    expect(byId.get(siblingProject.id)?.updatedAt.getTime()).toBe(
      before.get(siblingProject.id)!.updatedAt.getTime(),
    );

    // Another owner's folder and project are untouched.
    const [foreignFolderAfter] = await db
      .select()
      .from(projectFolders)
      .where(eq(projectFolders.id, foreignFolder.id));
    expect(foreignFolderAfter).toBeDefined();
    const [foreignProjectAfter] = await db
      .select()
      .from(projects)
      .where(eq(projects.id, foreignProject.id));
    expect(foreignProjectAfter.folderId).toBe(foreignFolder.id);

    // The deleted tree and another owner's folder are not found on retry.
    expect((await post("/delete", { id: root.id })).status).toBe(404);
    expect((await post("/delete", { id: foreignFolder.id })).status).toBe(404);
  });

  it("reports counts for a leaf folder without touching its ancestors", async () => {
    const owner = await createTestUser();
    const branch = await createFolder(owner.id, { name: "Branch" });
    const leaf = await createFolder(owner.id, { name: "Leaf", parentId: branch.id });
    const leafProject = await createProjectInFolder(owner.id, leaf.id, "Leaf project");
    const branchProject = await createProjectInFolder(owner.id, branch.id, "Branch project");
    sessionState.userId = owner.id;

    const response = await post("/delete", { id: leaf.id });
    expect(response.status).toBe(200);
    expect(((await response.json()) as FolderDeleteBody).data).toEqual({
      deletedFolderCount: 1,
      movedProjectCount: 1,
    });

    const remainingFolders = await db
      .select()
      .from(projectFolders)
      .where(eq(projectFolders.userId, owner.id));
    expect(remainingFolders.map((folder) => folder.id)).toEqual([branch.id]);
    const [leafAfter] = await db.select().from(projects).where(eq(projects.id, leafProject.id));
    expect(leafAfter.folderId).toBeNull();
    const [branchAfter] = await db.select().from(projects).where(eq(projects.id, branchProject.id));
    expect(branchAfter.folderId).toBe(branch.id);

    // Deleting a folder with no projects moves nothing.
    const empty = await createFolder(owner.id, { name: "Empty" });
    const emptyResponse = await post("/delete", { id: empty.id });
    expect(emptyResponse.status).toBe(200);
    expect(((await emptyResponse.json()) as FolderDeleteBody).data).toEqual({
      deletedFolderCount: 1,
      movedProjectCount: 0,
    });
  });
});

describe("project folder assignment on the projects routes", () => {
  afterEach(() => vi.restoreAllMocks());

  it("lists all, unfiled, and direct folder members through folderId", async () => {
    const owner = await createTestUser();
    sessionState.userId = owner.id;
    const folder = await createFolder(owner.id, { name: "Campaign" });
    const childFolder = await createFolder(owner.id, {
      name: "Campaign child",
      parentId: folder.id,
    });
    const directA = await createListProject(owner.id, { name: "Direct A", folderId: folder.id });
    const directB = await createListProject(owner.id, { name: "Direct B", folderId: folder.id });
    const nested = await createListProject(owner.id, { name: "Nested", folderId: childFolder.id });
    const unfiled = await createListProject(owner.id, { name: "Unfiled" });

    const all = await listProjectData({});
    expect(all.data.pagination.total).toBe(4);
    expect(all.data.projects.map((project) => project.id).sort()).toEqual(
      [directA.id, directB.id, nested.id, unfiled.id].sort(),
    );
    expect(all.data.projects.every((project) => project.folderId !== undefined)).toBe(true);

    const unfiledOnly = await listProjectData({ folderId: null });
    expect(unfiledOnly.data.projects.map((project) => project.id)).toEqual([unfiled.id]);
    expect(unfiledOnly.data.projects[0].folderId).toBeNull();
    expect(unfiledOnly.data.pagination).toEqual({ page: 1, limit: 10, total: 1 });

    // Only direct members are returned; projects in subfolders belong to the subfolder.
    const directOnly = await listProjectData({ folderId: folder.id, sort: "name", order: "asc" });
    expect(directOnly.data.projects.map((project) => project.id)).toEqual([directA.id, directB.id]);
    expect(directOnly.data.pagination).toEqual({ page: 1, limit: 10, total: 2 });

    const nestedOnly = await listProjectData({ folderId: childFolder.id });
    expect(nestedOnly.data.projects.map((project) => project.id)).toEqual([nested.id]);

    const emptyFolder = await listProjectData({ folderId: crypto.randomUUID() });
    expect(emptyFolder.data.projects).toEqual([]);
    expect(emptyFolder.data.pagination).toEqual({ page: 1, limit: 10, total: 0 });

    // folderId composes with the existing search/sort/page contract.
    const combined = await listProjectData({
      folderId: folder.id,
      search: "Direct",
      sort: "name",
      order: "desc",
      page: 1,
      limit: 1,
    });
    expect(combined.data.projects.map((project) => project.id)).toEqual([directB.id]);
    expect(combined.data.pagination).toEqual({ page: 1, limit: 1, total: 2 });
  });

  it("moves a project into an owned folder and back to unfiled", async () => {
    const owner = await createTestUser();
    sessionState.userId = owner.id;
    const folder = await createFolder(owner.id, { name: "Campaign" });
    const project = await createTestProject(owner.id, { name: "Movable" });

    const moveResponse = await createTestApp().request(`/api/projects/${project.id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ folderId: folder.id }),
    });
    expect(moveResponse.status).toBe(200);
    expect(
      ((await moveResponse.json()) as { data: { folderId: string | null } }).data.folderId,
    ).toBe(folder.id);
    const [stored] = await db.select().from(projects).where(eq(projects.id, project.id));
    expect(stored.folderId).toBe(folder.id);

    // Metadata-only responses keep exposing the assignment.
    const metadataResponse = await createTestApp().request(
      `/api/projects/${project.id}?response=metadata`,
      {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: "Renamed" }),
      },
    );
    expect(metadataResponse.status).toBe(200);
    expect(await metadataResponse.json()).toMatchObject({
      data: { name: "Renamed", folderId: folder.id },
    });

    const clearResponse = await createTestApp().request(`/api/projects/${project.id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ folderId: null }),
    });
    expect(clearResponse.status).toBe(200);
    expect(
      ((await clearResponse.json()) as { data: { folderId: string | null } }).data.folderId,
    ).toBeNull();
    const [cleared] = await db.select().from(projects).where(eq(projects.id, project.id));
    expect(cleared.folderId).toBeNull();

    // Omitting folderId leaves the current assignment untouched.
    await db.update(projects).set({ folderId: folder.id }).where(eq(projects.id, project.id));
    const renameOnly = await createTestApp().request(`/api/projects/${project.id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "Renamed again" }),
    });
    expect(renameOnly.status).toBe(200);
    const [afterRename] = await db.select().from(projects).where(eq(projects.id, project.id));
    expect(afterRename.folderId).toBe(folder.id);
  });

  it("rejects moving a project into another owner's or unknown folder", async () => {
    const owner = await createTestUser();
    const other = await createTestUser();
    const foreignFolder = await createFolder(other.id, { name: "Foreign" });
    const project = await createTestProject(owner.id, { name: "Movable" });
    sessionState.userId = owner.id;

    const foreignResponse = await createTestApp().request(`/api/projects/${project.id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ folderId: foreignFolder.id }),
    });
    expect(foreignResponse.status).toBe(404);
    expect(await foreignResponse.json()).toMatchObject({
      success: false,
      error: { message: "Folder not found" },
    });

    const missingResponse = await createTestApp().request(`/api/projects/${project.id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ folderId: crypto.randomUUID() }),
    });
    expect(missingResponse.status).toBe(404);

    const invalidResponse = await createTestApp().request(`/api/projects/${project.id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ folderId: "not-a-uuid" }),
    });
    expect(invalidResponse.status).toBe(400);

    const [stored] = await db.select().from(projects).where(eq(projects.id, project.id));
    expect(stored.folderId).toBeNull();
    expect(stored.name).toBe("Movable");

    // Another owner's project cannot be moved even when the folder belongs to the session owner.
    const foreignProject = await createTestProject(other.id, { name: "Foreign project" });
    await db
      .update(projects)
      .set({ folderId: foreignFolder.id })
      .where(eq(projects.id, foreignProject.id));
    const crossOwnerResponse = await createTestApp().request(`/api/projects/${foreignProject.id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "Hijacked" }),
    });
    expect(crossOwnerResponse.status).toBe(403);
  });
});
