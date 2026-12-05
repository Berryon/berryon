import { randomUUID } from "node:crypto";
import type { ReviewSyncResponse } from "@repo/shared";
import { eq, sql } from "drizzle-orm";
import { type Context, Hono } from "hono";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "../../db";
import {
  projectReviewLinks,
  projectReviewMembers,
  projectReviewPresence,
  projects,
} from "../../db/schema";
import { createTestProject, createTestUser } from "../../test/setup";
import { hashToken, type ReviewTx } from "./helpers";
import reviewRoute from "./index";

const actors = vi.hoisted(() => new Map<string, { id: string; name: string; email: string }>());
vi.mock("../../lib/mock-session", () => ({
  getSessionOrMock: async (c: Context) => {
    const user = actors.get(c.req.header("x-test-user") ?? "");
    return user ? { user, session: { id: "test" } } : null;
  },
}));
const app = new Hono().route("/review", reviewRoute);

beforeEach(() => actors.clear());

async function post(path: string, body: object, userId?: string) {
  const response = await app.request(`/review/${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", ...(userId && { "x-test-user": userId }) },
    body: JSON.stringify(body),
  });
  return { status: response.status, ...((await response.json()) as { data: ReviewSyncResponse }) };
}
async function setup() {
  const owner = await createTestUser();
  actors.set(owner.id, owner);
  const project = await createTestProject(owner.id);
  const token = "a".repeat(32);
  await db
    .insert(projectReviewLinks)
    .values({ projectId: project.id, token, tokenHash: hashToken(token) });
  return { owner, projectId: project.id, token };
}

// Hold real PostgreSQL locks until the competing request has reached a verified wait point.
async function hold(work: (tx: ReviewTx) => Promise<unknown>) {
  let enteredResolve!: () => void;
  let enteredReject!: (error: unknown) => void;
  let release!: () => void;
  const entered = new Promise<void>((resolve, reject) => {
    enteredResolve = resolve;
    enteredReject = reject;
  });
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const finished = db.transaction(async (tx) => {
    await tx.execute(sql`set local statement_timeout = '8s'`);
    await work(tx);
    enteredResolve();
    await gate;
  });
  void finished.catch(enteredReject);
  await entered;
  return async () => {
    release();
    await finished;
  };
}
async function waitingFor(query: string, count = 1) {
  await expect
    .poll(
      async () => {
        const [row] = await db.execute<{ count: number }>(sql`
      select count(*)::int as count from pg_stat_activity
      where datname = current_database() and pid <> pg_backend_pid()
        and wait_event_type = 'Lock' and query like ${`%${query}%`}
    `);
        return row.count;
      },
      { timeout: 3000, interval: 20 },
    )
    .toBeGreaterThanOrEqual(count);
}

const camera = { x: 1, y: 2, z: 1, pageId: "page:1", screenWidth: 800, screenHeight: 600 };

describe("review sync PostgreSQL concurrency", () => {
  it("renews expired connections concurrently and skips another renewal's locked lease", async () => {
    const { owner, projectId } = await setup();
    const first = randomUUID();
    const second = randomUUID();
    const abandoned = randomUUID();
    await db.insert(projectReviewPresence).values(
      [first, second, abandoned].map((connectionId) => ({
        projectId,
        connectionId,
        userId: owner.id,
        expiresAt: new Date(0),
      })),
    );
    const release = await hold((tx) =>
      tx
        .select()
        .from(projectReviewPresence)
        .where(eq(projectReviewPresence.connectionId, first))
        .for("update"),
    );
    const pending = post("sync", { projectId, connectionId: first, camera }, owner.id);
    let other: Awaited<ReturnType<typeof post>> | undefined;
    let concurrent: Promise<void> | undefined;
    try {
      await waitingFor('insert into "project_review_presence"');
      concurrent = post("sync", { projectId, connectionId: second, camera }, owner.id).then(
        (value) => {
          other = value;
        },
      );
      // The second request must finish while the first still holds its project SHARE lock.
      await expect.poll(() => other?.status, { timeout: 3000 }).toBe(200);
      await concurrent;
      expect(other?.data.presence.map((p) => p.connectionId)).toEqual([second]);
      expect(
        await db
          .select()
          .from(projectReviewPresence)
          .where(eq(projectReviewPresence.connectionId, abandoned)),
      ).toHaveLength(0);
    } finally {
      await release();
      await pending;
      await concurrent;
    }
    expect((await pending).status).toBe(200);
    const leases = await db.select().from(projectReviewPresence);
    expect(leases).toHaveLength(2);
    expect(leases.every((lease) => lease.expiresAt.getTime() > Date.now())).toBe(true);
  });

  it("makes revocation wait for an authorized sync, then rejects the next sync", async () => {
    const { owner, projectId, token } = await setup();
    const connectionId = randomUUID();
    await db
      .insert(projectReviewPresence)
      .values({ projectId, connectionId, expiresAt: new Date(0), linkHash: hashToken(token) });
    const release = await hold((tx) =>
      tx
        .select()
        .from(projectReviewPresence)
        .where(eq(projectReviewPresence.connectionId, connectionId))
        .for("update"),
    );
    const pending = post("sync", { projectId, token, connectionId });
    let revoke: ReturnType<typeof post> | undefined;
    try {
      await waitingFor('insert into "project_review_presence"');
      revoke = post("link", { projectId, action: "disable" }, owner.id);
      await waitingFor("for update");
    } finally {
      await release();
      await pending;
      await revoke;
    }
    expect((await pending).status).toBe(200);
    expect((await revoke)?.status).toBe(200);
    expect((await post("sync", { projectId, token, connectionId })).status).toBe(403);
  });

  it.each(["link", "member"] as const)(
    "reads %s access after waiting for a revocation transaction",
    async (access) => {
      const { projectId, token } = await setup();
      const member = await createTestUser();
      actors.set(member.id, member);
      if (access === "member") {
        await db.insert(projectReviewMembers).values({ projectId, userId: member.id });
      }
      const release = await hold(async (tx) => {
        await tx.select().from(projects).where(eq(projects.id, projectId)).for("update");
        if (access === "link") {
          await tx.delete(projectReviewLinks).where(eq(projectReviewLinks.projectId, projectId));
        } else {
          await tx
            .delete(projectReviewMembers)
            .where(eq(projectReviewMembers.projectId, projectId));
        }
      });
      const pending = post(
        "sync",
        {
          projectId,
          token: access === "link" ? token : undefined,
          connectionId: randomUUID(),
        },
        access === "member" ? member.id : undefined,
      );
      try {
        await waitingFor("for share");
      } finally {
        await release();
      }
      expect((await pending).status).toBe(403);
      expect(await db.select().from(projectReviewPresence)).toHaveLength(0);
    },
  );

  it("keeps the canvas document paired with its revision while an update waits", async () => {
    const { owner, projectId } = await setup();
    const connectionId = randomUUID();
    const canvas = (name: string) => ({
      document: {
        schema: {},
        store: {
          "page:1": { id: "page:1", typeName: "page", name, index: "a1" },
        },
      },
    });
    await db
      .update(projects)
      .set({ canvasData: canvas("before"), reviewRevision: 3 })
      .where(eq(projects.id, projectId));
    await db
      .insert(projectReviewPresence)
      .values({ projectId, connectionId, userId: owner.id, expiresAt: new Date(0) });
    const release = await hold((tx) =>
      tx
        .select()
        .from(projectReviewPresence)
        .where(eq(projectReviewPresence.connectionId, connectionId))
        .for("update"),
    );
    const pending = post("sync", { projectId, connectionId }, owner.id);
    let update: Promise<unknown> | undefined;
    try {
      await waitingFor('insert into "project_review_presence"');
      update = db
        .update(projects)
        .set({ canvasData: canvas("after"), reviewRevision: 4 })
        .where(eq(projects.id, projectId))
        .then((result) => result);
      await waitingFor('update "projects"');
    } finally {
      await release();
      await pending;
      await update;
    }
    const before = await pending;
    expect(before.status).toBe(200);
    expect(before.data.revision).toBe("3");
    expect(before.data.document?.store["page:1"]).toMatchObject({ name: "before" });
    const after = await post("sync", { projectId, connectionId, knownRevision: "3" }, owner.id);
    expect(after.data.revision).toBe("4");
    expect(after.data.document?.store["page:1"]).toMatchObject({ name: "after" });
  });
});
