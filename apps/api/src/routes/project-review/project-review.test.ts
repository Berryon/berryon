import { randomUUID } from "node:crypto";
import type { ReviewSettingsResponse, ReviewSyncResponse } from "@repo/shared";
import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "../../db";
import {
  projectReviewComments,
  projectReviewInvitations,
  projectReviewMembers,
  projectReviewPresence,
  projects,
  user,
} from "../../db/schema";
import { hasPendingReviewInvitation } from "../../lib/project-review-invitations";
import { createTestProject, createTestUser } from "../../test/setup";
import historyRoute from "../ai-images/history";
import projectsRoute from "../projects";
import reviewRoute from "./index";

const state = vi.hoisted(() => ({
  user: null as null | { id: string; name: string; email: string; emailVerified: boolean },
  sendEmail: vi.fn(),
}));
vi.mock("../../lib/mock-session", () => ({
  getSessionOrMock: async () => (state.user ? { user: state.user, session: { id: "test" } } : null),
}));
vi.mock("../../lib/transactional-email", () => ({ sendEmail: state.sendEmail }));
const app = new Hono()
  .route("/api/project-review", reviewRoute)
  .route("/api/projects", projectsRoute)
  .route("/api/ai-images", historyRoute);
async function post<T = Record<string, unknown>>(path: string, body: object) {
  const response = await app.request(`/api/project-review/${path}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  return {
    status: response.status,
    ...((await response.json()) as {
      success: boolean;
      data: T;
      error?: { message: string; code: string };
    }),
  };
}
async function actor(email: string) {
  const account = await createTestUser({ email });
  await db.update(user).set({ emailVerified: true }).where(eq(user.id, account.id));
  return { id: account.id, name: account.name, email, emailVerified: true };
}
async function setup() {
  const owner = await actor("owner@gmail.com");
  const member = await actor("member@example.org");
  const other = await actor("other@gmail.com");
  const project = await createTestProject(owner.id, { isPublic: true });
  state.user = owner;
  return { owner, member, other, projectId: project.id };
}
async function enable(projectId: string) {
  return (await post<ReviewSettingsResponse>("link", { projectId, action: "enable" })).data.token!;
}
async function sync(projectId: string, token?: string, extra: object = {}) {
  return post<ReviewSyncResponse>("sync", {
    projectId,
    token,
    connectionId: randomUUID(),
    ...extra,
  });
}
async function invite(projectId: string, email: string) {
  const response = await post<{ invitation: { id: string; status: string } }>("invite", {
    projectId,
    email,
  });
  const html = state.sendEmail.mock.calls.at(-1)?.[2] as string;
  const token = html?.match(/\/review\/invite\/([A-Za-z0-9_-]+)/)?.[1];
  expect(token).toBeTruthy();
  return { ...response, token: token! };
}

beforeEach(() => {
  state.user = null;
  state.sendEmail.mockReset().mockResolvedValue(undefined);
});
describe("project review authorization and synchronization", () => {
  it("keeps owner/private APIs owner-only even for isPublic projects", async () => {
    const { projectId, other, owner } = await setup();
    state.user = other;
    expect((await sync(projectId)).status).toBe(403);
    expect((await app.request(`/api/projects/${projectId}`)).status).toBe(403);
    expect((await app.request(`/api/ai-images/project/${projectId}`)).status).toBe(403);
    expect((await post("settings", { projectId })).status).toBe(403);
    state.user = null;
    expect((await sync(projectId)).status).toBe(403);
    state.user = owner;
    expect((await sync(projectId)).status).toBe(200);
  });

  it("resets and closes links immediately while preserving independent membership", async () => {
    const { projectId, owner, member } = await setup();
    const token = await enable(projectId);
    expect((await post<ReviewSettingsResponse>("settings", { projectId })).data.token).toBe(token);
    await db.insert(projectReviewMembers).values({ projectId, userId: member.id });
    state.user = null;
    const anonymous = await sync(projectId, token);
    expect(anonymous.status).toBe(200);
    expect(anonymous.data.viewer).toEqual({ id: null, isOwner: false, canComment: false });
    expect(
      (
        await post("comment-add", {
          projectId,
          token,
          clientMutationId: randomUUID(),
          body: "x",
          anchor: { pageId: "page:1", x: 0, y: 0 },
        })
      ).status,
    ).toBe(401);
    state.user = owner;
    const reset = await post<ReviewSettingsResponse>("link", { projectId, action: "reset" });
    expect(reset.data.token).not.toBe(token);
    state.user = null;
    expect((await sync(projectId, token)).status).toBe(403);
    expect((await sync(projectId, reset.data.token!)).status).toBe(200);
    state.user = owner;
    await post("link", { projectId, action: "disable" });
    state.user = member;
    expect((await sync(projectId)).status).toBe(200);
    state.user = null;
    expect((await sync(projectId, reset.data.token!)).status).toBe(403);
    state.user = owner;
    const reopened = await enable(projectId);
    expect(reopened).not.toBe(reset.data.token);
    await post("member-remove", { projectId, userId: member.id });
    state.user = member;
    expect((await sync(projectId)).status).toBe(403);
    expect((await sync(projectId, reopened)).status).toBe(200);
    expect((await post<{ projects: unknown[] }>("shared-list", {})).data.projects).toEqual([]);
    await db.update(projects).set({ deletedAt: new Date() }).where(eq(projects.id, projectId));
    expect((await sync(projectId, reopened)).status).toBe(404);
  });

  it("filters snapshot secrets and unreferenced assets; only fetches changed documents", async () => {
    const { projectId, owner } = await setup();
    await db
      .update(projects)
      .set({
        canvasData: {
          session: { private: "secret-session" },
          agent: "secret-agent",
          document: {
            schema: { schemaVersion: 2 },
            store: {
              "page:1": {
                id: "page:1",
                typeName: "page",
                name: "Page",
                index: "a1",
                meta: { secret: "page-secret" },
              },
              "shape:1": {
                id: "shape:1",
                typeName: "shape",
                type: "image",
                props: { assetId: "asset:used", w: 10, h: 20 },
                meta: {
                  name: "Visible label",
                  source: "generating",
                  prompt: "secret-prompt",
                  generation: { taskId: "secret-task" },
                  videoUrl: { secret: "nested-secret" },
                  textLayout: {
                    color: "#fff",
                    fontId: { secret: "nested-font" },
                    noWrap: true,
                    italic: true,
                    underline: false,
                    uppercase: true,
                    boxHeight: 100,
                    verticalAlign: "middle",
                    private: "secret-layout",
                  },
                  imageStyle: {
                    kind: "vector",
                    color: "#ffffff",
                    borderRadius: 12,
                    private: "secret-image-style",
                  },
                  imageFit: {
                    fit: "contain",
                    positionX: "left",
                    private: "secret-image-fit",
                  },
                },
              },
              "shape:vector": {
                id: "shape:vector",
                typeName: "shape",
                type: "vector-box",
                props: { w: 120, h: 80 },
                meta: {
                  editable: {
                    kind: "vector",
                    color: "#abcdef",
                    gradient: {
                      kind: "linear",
                      angle: 45,
                      stops: [
                        { offset: 0, color: "#abcdef", private: "secret-stop" },
                        { offset: 1, color: "#123456" },
                      ],
                      private: "secret-gradient",
                    },
                    private: "secret-editable",
                  },
                  prompt: "secret-vector-prompt",
                },
              },
              "shape:script": {
                id: "shape:script",
                typeName: "shape",
                type: "script",
                props: {
                  w: 10,
                  h: 10,
                  title: "Visible",
                  content: "visible script",
                  committedIdentity: "secret-identity",
                },
              },
              "shape:storyboard": {
                id: "shape:storyboard",
                typeName: "shape",
                type: "storyboard-table",
                props: {
                  w: 400,
                  h: 300,
                  title: "Visible storyboard",
                  rows: [],
                  characters: [{ name: "secret-character", thumbnailUrl: "secret-thumbnail" }],
                  refImageIds: ["secret-reference"],
                },
              },
              "asset:used": {
                id: "asset:used",
                typeName: "asset",
                type: "image",
                props: { src: "https://example.org/visible.png", w: 10, h: 20 },
                meta: { prompt: "asset-secret" },
              },
              "asset:hidden": {
                id: "asset:hidden",
                typeName: "asset",
                props: { src: "secret-url" },
              },
              "shape:bookmark": {
                id: "shape:bookmark",
                typeName: "shape",
                type: "bookmark",
                props: { assetId: "asset:bookmark" },
              },
              "asset:bookmark": {
                id: "asset:bookmark",
                typeName: "asset",
                type: "bookmark",
                props: {
                  title: "Visible bookmark",
                  description: "Visible description",
                  image: "https://example.org/cover.png",
                  favicon: "https://example.org/favicon.ico",
                  src: "https://example.org",
                  name: "secret-non-bookmark-field",
                },
                meta: { private: "secret-bookmark" },
              },
              "instance:1": { id: "instance:1", typeName: "instance", secret: "instance-secret" },
            },
          },
        },
      })
      .where(eq(projects.id, projectId));
    const token = await enable(projectId);
    state.user = null;
    const first = await sync(projectId, token);
    expect(first.status).toBe(200);
    expect(JSON.stringify(first.data)).not.toContain("secret");
    expect(first.data.document?.store["asset:used"]).toBeTruthy();
    expect(first.data.document?.store["asset:hidden"]).toBeUndefined();
    expect(first.data.document?.store["shape:storyboard"]).toMatchObject({
      props: { characters: [], refImageIds: [], title: "Visible storyboard" },
    });
    expect(first.data.document?.store["asset:bookmark"]).toEqual({
      id: "asset:bookmark",
      typeName: "asset",
      type: "bookmark",
      props: {
        title: "Visible bookmark",
        description: "Visible description",
        image: "https://example.org/cover.png",
        favicon: "https://example.org/favicon.ico",
        src: "https://example.org",
      },
      meta: {},
    });
    expect(first.data.document?.store["shape:1"]).toMatchObject({
      meta: {
        name: "Visible label",
        source: "generating",
        textLayout: {
          color: "#fff",
          noWrap: true,
          italic: true,
          underline: false,
          uppercase: true,
          boxHeight: 100,
          verticalAlign: "middle",
        },
        imageStyle: { kind: "vector", color: "#ffffff", borderRadius: 12 },
        imageFit: { fit: "contain", positionX: "left", positionY: "center" },
      },
    });
    expect(first.data.document?.store["shape:vector"]).toMatchObject({
      meta: {
        editable: {
          kind: "vector",
          color: "#abcdef",
          gradient: {
            kind: "linear",
            angle: 45,
            stops: [
              { offset: 0, color: "#abcdef" },
              { offset: 1, color: "#123456" },
            ],
          },
        },
      },
    });
    expect(
      (await sync(projectId, token, { knownRevision: first.data.revision })).data.document,
    ).toBeUndefined();
    state.user = owner;
    const update = await app.request(`/api/projects/${projectId}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "Updated" }),
    });
    expect(update.status).toBe(200);
    expect(
      (await sync(projectId, token, { knownRevision: first.data.revision })).data.document,
    ).toBeTruthy();
  });

  it("lets only the owner editor skip snapshots while keeping review state in sync", async () => {
    const { projectId, other } = await setup();
    const token = await enable(projectId);
    const editor = {
      connectionId: randomUUID(),
      camera: { pageId: "page:1", x: 2, y: 4, z: 1, screenWidth: 800, screenHeight: 600 },
      includeDocument: false,
    };
    const first = await sync(projectId, undefined, editor);
    expect(first.data.document).toBeUndefined();
    expect(first.data.presence).toMatchObject([{ camera: editor.camera, isOwner: true }]);
    await post("comment-add", {
      projectId,
      body: "Please review",
      clientMutationId: randomUUID(),
      anchor: { pageId: "page:1", x: 2, y: 4 },
    });
    await db
      .update(projects)
      .set({
        reviewRevision: 42,
        canvasData: { document: { store: { "page:1": { id: "page:1", typeName: "page" } } } },
      })
      .where(eq(projects.id, projectId));
    const changed = { ...editor, knownRevision: first.data.revision };
    const next = await sync(projectId, undefined, changed);
    expect(next.data.revision).toBe("42");
    expect(next.data.document).toBeUndefined();
    expect(next.data.threads[0].comments[0].body).toBe("Please review");

    const page = await sync(projectId, undefined, { knownRevision: first.data.revision });
    expect(page.data.document?.store["page:1"]).toBeDefined();
    expect(page.data.threads).toEqual(next.data.threads);
    state.user = other;
    expect((await sync(projectId, undefined, { includeDocument: false })).status).toBe(403);
    const viewer = await sync(projectId, token, { includeDocument: false });
    expect(viewer.data.document).toEqual(page.data.document);
  });

  it("shares authorized viewer cursors while protecting identities, leases, and revocation", async () => {
    const { projectId, owner, other } = await setup();
    const token = await enable(projectId);
    const connectionId = randomUUID();
    const camera = {
      pageId: "page:1",
      x: 3,
      y: 4,
      z: 1,
      screenWidth: 900,
      screenHeight: 700,
      cursor: { x: 12, y: 34 },
    };
    expect((await sync(projectId, undefined, { connectionId, camera })).status).toBe(200);
    state.user = other;
    expect((await sync(projectId, token, { connectionId, camera })).status).toBe(409);
    const watcher = await sync(projectId, token, { camera });
    expect(watcher.data.presence.find((p) => p.isOwner)?.camera).toEqual(camera);
    expect(watcher.data.viewer).toEqual({ id: other.id, isOwner: false, canComment: true });
    expect(watcher.data.presence.find((p) => p.user?.id === other.id)).toMatchObject({
      camera,
      isOwner: false,
    });
    expect(
      (await sync(projectId, token, { camera: { ...camera, cursor: { x: null, y: 1 } } })).status,
    ).toBe(400);
    state.user = null;
    expect((await sync(projectId, token, { connectionId, camera })).status).toBe(409);
    const guestId = randomUUID();
    const guest = await sync(projectId, token, { connectionId: guestId, camera });
    expect(guest.data.viewer).toEqual({ id: null, isOwner: false, canComment: false });
    expect(guest.data.presence.find((p) => p.connectionId === guestId)).toMatchObject({
      user: null,
      camera,
      isOwner: false,
    });
    state.user = owner;
    const ownerView = await sync(projectId, undefined, { connectionId, camera });
    expect(ownerView.data.presence.find((p) => p.user?.id === other.id)?.camera).toEqual(camera);
    expect(ownerView.data.presence.find((p) => p.connectionId === guestId)?.camera).toEqual(camera);
    state.user = other;
    await db
      .update(projectReviewPresence)
      .set({ expiresAt: new Date(0) })
      .where(eq(projectReviewPresence.connectionId, connectionId));
    expect((await sync(projectId, token)).data.presence.some((p) => p.isOwner)).toBe(false);
    state.user = owner;
    await post("link", { projectId, action: "reset" });
    const reset = await sync(projectId);
    expect(reset.data.presence.some((p) => p.user?.id === other.id)).toBe(false);
    expect(reset.data.presence.some((p) => p.connectionId === guestId)).toBe(false);
  });

  it("keeps same-account windows distinct and orders latest leases before connection-ID ties", async () => {
    const { projectId, owner } = await setup();
    const firstId = "00000000-0000-4000-8000-000000000001";
    const secondId = "00000000-0000-4000-8000-000000000002";
    const currentId = "00000000-0000-4000-8000-000000000003";
    await sync(projectId, undefined, { connectionId: secondId });
    await sync(projectId, undefined, { connectionId: firstId });
    await db
      .update(projectReviewPresence)
      .set({ expiresAt: new Date(Date.now() + 30000) })
      .where(eq(projectReviewPresence.projectId, projectId));
    const current = await sync(projectId, undefined, { connectionId: currentId });
    expect(current.data.viewer.id).toBe(owner.id);
    expect(current.data.presence.map((p) => p.connectionId)).toEqual([
      firstId,
      secondId,
      currentId,
    ]);
    expect(current.data.presence.every((p) => p.user?.id === owner.id && p.isOwner)).toBe(true);
  });
});

describe("review invitations", () => {
  it("binds acceptance to verified exact normalized email; permits idempotent acceptance", async () => {
    const { projectId, owner, member, other } = await setup();
    const invitation = await invite(projectId, `  ${member.email.toUpperCase()}  `);
    expect(invitation.data.invitation.status).toBe("sent");
    expect(await hasPendingReviewInvitation(member.email)).toBe(true);
    state.user = null;
    const preview = await post("invite-preview", { token: invitation.token });
    expect(preview.status).toBe(200);
    expect(JSON.stringify(preview.data)).not.toContain(member.email);
    expect((await post("invite-accept", { token: invitation.token })).status).toBe(401);
    state.user = other;
    expect((await post("invite-accept", { token: invitation.token })).status).toBe(403);
    state.user = { ...member, emailVerified: false };
    expect((await post("invite-accept", { token: invitation.token })).status).toBe(403);
    state.user = member;
    const pending = await post<{ invitations: { invitationId: string }[] }>("shared-list", {});
    expect(pending.data.invitations[0].invitationId).toBe(invitation.data.invitation.id);
    const accepted = await Promise.all([
      post("invite-accept", { token: invitation.token }),
      post("invite-accept", { invitationId: invitation.data.invitation.id }),
    ]);
    expect(accepted.map((v) => v.status)).toEqual([200, 200]);
    expect(await hasPendingReviewInvitation(member.email)).toBe(false);
    expect(await db.select().from(projectReviewMembers)).toHaveLength(1);
    expect((await sync(projectId)).status).toBe(200);
    await db
      .update(projectReviewInvitations)
      .set({ expiresAt: new Date(0) })
      .where(eq(projectReviewInvitations.id, invitation.data.invitation.id));
    expect((await post("invite-preview", { token: invitation.token })).data).toMatchObject({
      canView: true,
    });
    expect((await post("invite-accept", { token: invitation.token })).status).toBe(404);
    state.user = owner;
    expect((await post("invite-preview", { token: invitation.token })).data).toMatchObject({
      canView: true,
    });
    await post("member-remove", { projectId, userId: member.id });
    state.user = member;
    expect((await post("invite-accept", { token: invitation.token })).status).toBe(404);
  });

  it("invalidates resend, revoked and expired tokens and reports delivery failures", async () => {
    const { projectId, member, owner } = await setup();
    const first = await invite(projectId, member.email);
    expect((await post("invite", { projectId, email: member.email })).status).toBe(429);
    await db.update(projectReviewInvitations).set({ createdAt: new Date(Date.now() - 31000) });
    const second = await invite(projectId, member.email);
    expect((await post("invite-preview", { token: first.token })).status).toBe(404);
    expect((await post("invite-preview", { token: second.token })).status).toBe(200);
    await post("invite-revoke", { projectId, invitationId: second.data.invitation.id });
    expect((await post("invite-preview", { token: second.token })).data).toMatchObject({
      canView: true,
    });
    state.user = member;
    expect((await post("invite-preview", { token: second.token })).status).toBe(404);
    expect((await post("invite-accept", { token: second.token })).status).toBe(404);
    state.user = owner;
    await db.update(projectReviewInvitations).set({ createdAt: new Date(Date.now() - 31000) });
    const third = await invite(projectId, member.email);
    await db
      .update(projectReviewInvitations)
      .set({ expiresAt: new Date(0) })
      .where(eq(projectReviewInvitations.id, third.data.invitation.id));
    state.user = member;
    expect((await post("invite-preview", { token: third.token })).status).toBe(404);
    expect((await post("invite-accept", { token: third.token })).status).toBe(404);
    state.user = owner;
    expect(await hasPendingReviewInvitation(member.email)).toBe(false);
    await db.update(projectReviewInvitations).set({ createdAt: new Date(Date.now() - 31000) });
    state.sendEmail.mockRejectedValueOnce(new Error("failed"));
    expect((await invite(projectId, member.email)).data.invitation.status).toBe("failed");
    expect(
      (await post("invite", { projectId, email: "not-registered@mailinator.com" })).status,
    ).toBe(409);
  });
});

describe("review discussions", () => {
  it("enforces author and project boundaries, preserves replies and deduplicates retries", async () => {
    const { projectId, owner, member, other } = await setup();
    const token = await enable(projectId);
    state.user = member;
    const input = {
      projectId,
      token,
      body: "Review this",
      clientMutationId: randomUUID(),
      anchor: { pageId: "page:1", shapeId: "shape:1", x: 12, y: 40, localX: 1, localY: 2 },
    };
    const [first, retry] = await Promise.all([
      post<{ commentId: string; threadId: string }>("comment-add", input),
      post<{ commentId: string; threadId: string }>("comment-add", input),
    ]);
    expect(first.data).toEqual(retry.data);
    expect(await db.select().from(projectReviewComments)).toHaveLength(1);
    state.user = other;
    expect(
      (
        await post("comment-edit", {
          projectId,
          token,
          commentId: first.data.commentId,
          body: "Hijack",
        })
      ).status,
    ).toBe(403);
    expect(
      (await post("comment-delete", { projectId, token, commentId: first.data.commentId })).status,
    ).toBe(403);
    expect(
      (
        await post("thread-resolve", {
          projectId,
          token,
          threadId: first.data.threadId,
          resolved: true,
        })
      ).status,
    ).toBe(403);
    const reply = await post<{ commentId: string }>("comment-add", {
      projectId,
      token,
      threadId: first.data.threadId,
      body: "Reply",
      clientMutationId: randomUUID(),
    });
    expect(reply.status).toBe(200);
    state.user = member;
    expect(
      (
        await post("comment-edit", {
          projectId,
          token,
          commentId: first.data.commentId,
          body: "Edited",
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await post("thread-resolve", {
          projectId,
          token,
          threadId: first.data.threadId,
          resolved: true,
        })
      ).status,
    ).toBe(200);
    const another = await createTestProject(owner.id);
    state.user = owner;
    expect(
      (await post("comment-delete", { projectId: another.id, commentId: first.data.commentId }))
        .status,
    ).toBe(404);
    expect(
      (
        await post("comment-add", {
          projectId: another.id,
          threadId: first.data.threadId,
          body: "cross project",
          clientMutationId: randomUUID(),
        })
      ).status,
    ).toBe(404);
    expect(
      (await post("comment-delete", { projectId, commentId: first.data.commentId })).status,
    ).toBe(200);
    expect(
      (await post("thread-resolve", { projectId, threadId: first.data.threadId, resolved: false }))
        .status,
    ).toBe(200);
    const final = await sync(projectId);
    expect(final.data.threads[0].comments[0]).toMatchObject({ deleted: true, body: "" });
    expect(final.data.threads[0].comments[1].body).toBe("Reply");
    await post("link", { projectId, action: "disable" });
    state.user = other;
    expect(
      (await post("comment-delete", { projectId, token, commentId: reply.data.commentId })).status,
    ).toBe(403);
  });

  it("returns conflict for a mutation id concurrently used in different projects", async () => {
    const { owner, projectId } = await setup();
    const second = await createTestProject(owner.id);
    const body = {
      body: "x",
      clientMutationId: randomUUID(),
      anchor: { pageId: "page:1", x: 0, y: 0 },
    };
    const result = await Promise.all([
      post("comment-add", { ...body, projectId }),
      post("comment-add", { ...body, projectId: second.id }),
    ]);
    expect(result.map((v) => v.status).sort()).toEqual([200, 409]);
  });
});
