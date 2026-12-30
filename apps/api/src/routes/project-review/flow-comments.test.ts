import { randomUUID } from "node:crypto";
import {
  createNodeFlowDocument,
  type ReviewSettingsResponse,
  type ReviewSyncResponse,
  type SharedFlow,
} from "@repo/shared";
import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "../../db";
import {
  projectReviewComments,
  projectReviewLinks,
  projectReviewMembers,
  projectReviewPresence,
  projectReviewThreads,
  projects,
  user,
} from "../../db/schema";
import { createTestProject, createTestUser } from "../../test/setup";
import route from "./index";

type Actor = { id: string; name: string; email: string };
const session = vi.hoisted(() => ({ user: null as null | Actor }));
vi.mock("../../lib/mock-session", () => ({
  getSessionOrMock: async () => (session.user ? session : null),
}));
const app = new Hono().route("/", route);

async function post<T = Record<string, unknown>>(path: string, input: object, status = 200) {
  const response = await app.request(`/${path}`, {
    method: "POST",
    body: JSON.stringify(input),
    headers: { "Content-Type": "application/json" },
  });
  const body = (await response.json()) as { data: T };
  expect(response.status, JSON.stringify(body)).toBe(status);
  return body.data;
}
async function actor(name: string): Promise<Actor> {
  const { id, email } = await createTestUser();
  await db
    .update(user)
    .set({ name, image: `https://img.test/${name}` })
    .where(eq(user.id, id));
  return { id, name, email };
}
const node = (id: string, x = 0) => ({
  id,
  title: id,
  type: "text" as const,
  position: { x, y: 0 },
  text: "private",
  media: null,
  origin: null,
  draft: { prompt: "", count: 1 as const },
});
async function createFlow(ownerId: string, ids = ["real-first", "real-second"]) {
  const { id } = await createTestProject(ownerId);
  await db
    .update(projects)
    .set({
      editorType: "flow",
      canvasData: { ...createNodeFlowDocument(), nodes: ids.map((name, i) => node(name, i * 500)) },
    })
    .where(eq(projects.id, id));
  return id;
}
const link = async (projectId: string, action: string) =>
  (await post<{ token: string | null }>("flow/link", { projectId, action })).token!;
const sync = (projectId: string, token?: string, status = 200) =>
  post<ReviewSyncResponse>("sync", { projectId, token, connectionId: randomUUID() }, status);
const add = (input: object, status = 200) =>
  post<{ threadId: string; commentId: string }>(
    "comment-add",
    { clientMutationId: randomUUID(), body: "too dark here", ...input },
    status,
  );
const at = (shapeId?: string) => ({ pageId: "flow", x: 5, y: 6, shapeId, localX: 5, localY: 6 });

async function setup() {
  const owner = await actor("Olive");
  const viewer = await actor("Vera");
  const other = await actor("Otis");
  const projectId = await createFlow(owner.id);
  session.user = owner;
  const token = await link(projectId, "enable");
  const access = { projectId, token };
  const view = () => post<SharedFlow>("flow/view", access);
  return { owner, viewer, other, projectId, token, access, view };
}

beforeEach(() => {
  session.user = null;
});

describe("node canvas comments", () => {
  it("shares one discussion between the owner and link viewers without internal ids", async () => {
    const { owner, viewer, other, projectId, token, access, view } = await setup();
    const [first, second] = (await view()).nodes;
    expect(new Set([first.id, second.id]).size).toBe(2);

    session.user = viewer;
    const { threadId } = await add({ ...access, anchor: at(second.id) });
    const [stored] = await db.select().from(projectReviewThreads);
    expect(stored.anchor).toMatchObject({ pageId: "flow", shapeId: "real-second", localX: 5 });

    session.user = owner;
    await add({ projectId, threadId, body: "On it" });
    const mine = await sync(projectId);
    expect(mine.viewer).toEqual({ id: owner.id, isOwner: true, canComment: true });
    expect(mine.threads[0].anchor.shapeId).toBe("real-second");
    expect(mine.threads[0].comments.map(({ author }) => author.id)).toEqual([viewer.id, owner.id]);

    session.user = other;
    const seen = await sync(projectId, token);
    expect(seen.document).toBeUndefined();
    expect(seen.threads[0].anchor.shapeId).toBe(second.id);
    expect(seen.threads[0].comments.map(({ author }) => author.name)).toEqual(["Vera", "Olive"]);
    const text = JSON.stringify(seen);
    for (const secret of [
      "real-",
      "private",
      token,
      owner.id,
      viewer.id,
      owner.email,
      viewer.email,
      "img.test",
    ])
      expect(text).not.toContain(secret);

    session.user = viewer;
    expect((await sync(projectId, token)).threads[0].comments[0].author.id).toBe(viewer.id);
    session.user = null;
    const guest = await sync(projectId, token);
    expect(guest.viewer).toEqual({ id: null, isOwner: false, canComment: false });
    expect(guest.threads[0].comments).toHaveLength(2);
    await add({ ...access, threadId }, 401);
    expect(await db.select().from(projectReviewPresence)).toHaveLength(0);
  });

  it("gives the owner link ids too when the link itself is opened", async () => {
    const { projectId, token, access, view } = await setup();
    await add({ projectId, anchor: at("real-first") });
    const [first] = (await view()).nodes;
    expect((await sync(projectId, token)).threads[0].anchor.shapeId).toBe(first.id);
    await add({ ...access, anchor: at(first.id) });
    expect((await sync(projectId)).threads.map(({ anchor }) => anchor.shapeId)).toEqual([
      "real-first",
      "real-first",
    ]);
  });

  it("keeps a comment on its node when the canvas changes and rejects unknown nodes", async () => {
    const { viewer, projectId, access, view } = await setup();
    const [first, second] = (await view()).nodes;
    await db
      .update(projects)
      .set({
        canvasData: { ...createNodeFlowDocument(), nodes: [node("new"), node("real-second")] },
      })
      .where(eq(projects.id, projectId));
    expect((await view()).nodes[1].id).toBe(second.id);
    session.user = viewer;
    await add({ ...access, anchor: at(second.id) });
    expect((await db.select().from(projectReviewThreads))[0].anchor.shapeId).toBe("real-second");
    for (const unknown of [first.id, "real-second", "0", "f".repeat(32)])
      await add({ ...access, anchor: at(unknown) }, 409);
    await add({ ...access, anchor: { pageId: "page:other", x: 1, y: 2 } });
    expect(await db.select().from(projectReviewThreads)).toHaveLength(2);
    expect((await sync(projectId, access.token)).threads[1].anchor).toEqual({
      pageId: "flow",
      x: 1,
      y: 2,
    });
  });

  it("refuses every request without the exact live link", async () => {
    const { owner, viewer, projectId, token, access } = await setup();
    const otherFlow = await createFlow(owner.id);
    const otherToken = await link(otherFlow, "enable");
    const { threadId, commentId } = await add({ projectId, anchor: at("real-first") });
    const everything = async (attempt: { projectId: string; token?: string }) => {
      await sync(attempt.projectId, attempt.token, 404);
      await add({ ...attempt, threadId }, 404);
      await add({ ...attempt, anchor: at() }, 404);
      await post("comment-edit", { ...attempt, commentId, body: "x" }, 404);
      await post("comment-delete", { ...attempt, commentId }, 404);
      await post("thread-resolve", { ...attempt, threadId, resolved: true }, 404);
    };
    for (const person of [viewer, null]) {
      session.user = person;
      await everything({ projectId });
      await everything({ projectId, token: "x".repeat(43) });
      await everything({ projectId, token: otherToken });
      await everything({ projectId: randomUUID(), token });
    }
    session.user = viewer;
    await add({ projectId: otherFlow, token: otherToken, threadId }, 404);
    await post(
      "comment-edit",
      { projectId: otherFlow, token: otherToken, commentId, body: "x" },
      404,
    );

    session.user = owner;
    await link(projectId, "disable");
    await everything(access);
    session.user = viewer;
    await everything(access);
    session.user = owner;
    expect((await sync(projectId)).threads).toHaveLength(1);
    const next = await link(projectId, "enable");
    session.user = viewer;
    await everything(access);
    expect((await sync(projectId, next)).threads).toHaveLength(1);

    await db.update(projects).set({ deletedAt: new Date() }).where(eq(projects.id, projectId));
    await everything({ projectId, token: next });
    session.user = owner;
    await everything({ projectId });
  });

  it("never mixes node canvas links with design canvas links or members", async () => {
    const { owner, viewer, projectId, token } = await setup();
    const { id: design } = await createTestProject(owner.id);
    const { token: designToken } = await post<ReviewSettingsResponse>("link", {
      projectId: design,
      action: "enable",
    });
    const { token: reviewToken } = await post<ReviewSettingsResponse>("link", {
      projectId,
      action: "enable",
    });
    await db.insert(projectReviewMembers).values({ projectId, userId: viewer.id });
    expect(await db.select().from(projectReviewLinks)).toHaveLength(2);
    session.user = viewer;
    await sync(projectId, undefined, 404);
    await sync(projectId, reviewToken!, 404);
    await sync(projectId, designToken!, 404);
    await sync(design, token, 403);
    await add({ projectId: design, token, anchor: { pageId: "page:1", x: 0, y: 0 } }, 403);
    expect((await sync(design, designToken!)).document).toBeDefined();
  });

  it("lets authors edit, authors and the owner delete and resolve, and nobody else", async () => {
    const { owner, viewer, other, projectId, access } = await setup();
    session.user = viewer;
    const { threadId, commentId } = await add({ ...access, anchor: at() });
    const edit = (status: number) =>
      post("comment-edit", { ...access, commentId, body: "warmer" }, status);
    const remove = (id: string, status: number) =>
      post("comment-delete", { ...access, commentId: id }, status);
    const resolve = (resolved: boolean, status: number) =>
      post("thread-resolve", { ...access, threadId, resolved }, status);
    session.user = null;
    await edit(401);
    await remove(commentId, 401);
    await resolve(true, 401);
    session.user = other;
    await edit(403);
    await remove(commentId, 403);
    await resolve(true, 403);
    const reply = await add({ ...access, threadId, body: "Agreed" });
    session.user = owner;
    await edit(403);
    await resolve(true, 200);
    await remove(reply.commentId, 200);
    session.user = viewer;
    await edit(200);
    await resolve(false, 200);
    expect((await sync(projectId, access.token)).threads[0]).toMatchObject({
      resolved: false,
      comments: [{ body: "warmer" }, { body: "", deleted: true }],
    });
    await remove(commentId, 200);
    expect((await sync(projectId, access.token)).threads).toEqual([]);
  });

  it("saves a retried comment once and limits how fast a viewer can post", async () => {
    const { owner, viewer, projectId, access } = await setup();
    session.user = viewer;
    const clientMutationId = randomUUID();
    const first = await add({ ...access, clientMutationId, anchor: at() });
    expect(await add({ ...access, clientMutationId, anchor: at() })).toEqual(first);
    for (let i = 1; i < 20; i += 1) await add({ ...access, threadId: first.threadId });
    await add({ ...access, threadId: first.threadId }, 429);
    expect(await db.select().from(projectReviewComments)).toHaveLength(20);
    session.user = owner;
    await add({ projectId, threadId: first.threadId });
  });

  it("hides a display name that is an email address", async () => {
    const { viewer, projectId, access } = await setup();
    await db.update(user).set({ name: viewer.email }).where(eq(user.id, viewer.id));
    session.user = viewer;
    await add({ ...access, anchor: at() });
    session.user = null;
    const seen = await sync(projectId, access.token);
    expect(seen.threads[0].comments[0].author.name).toBe("");
    expect(JSON.stringify(seen)).not.toContain(viewer.email);
  });
});
