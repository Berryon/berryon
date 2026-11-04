import { asc, eq } from "drizzle-orm";
import { Hono } from "hono";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "../db";
import { subjectRefs, subjects } from "../db/schema";
import { createTestUser } from "../test/setup";
import subjectsRoute from "./subjects";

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
  app.route("/api/subjects", subjectsRoute);
  return app;
}

function request(path: string, body: Record<string, unknown> = {}) {
  return createTestApp().request(`/api/subjects${path}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

interface SubjectRefResponse {
  mediaId: string;
  url: string;
  mediaType: "image" | "video";
  width?: number;
  height?: number;
}

interface SubjectResponse {
  id: string;
  name: string;
  description: string;
  refs: SubjectRefResponse[];
  createdAt: string;
  updatedAt: string;
}

interface SubjectListResponse {
  success: boolean;
  data: { items: SubjectResponse[] };
}

interface SubjectResponseBody {
  success: boolean;
  data: SubjectResponse;
}

const imageRef = {
  mediaId: "media-image",
  url: "https://img.berryon.art/subjects/actor.png",
  mediaType: "image",
  width: 1024,
  height: 768,
} as const;

const videoRef = {
  mediaId: "media-video",
  url: "https://cdn.berryon.art/subjects/clip.mp4",
  mediaType: "video",
} as const;

async function createSubjectViaApi(body: Record<string, unknown>) {
  const response = await request("/create", body);
  expect(response.status).toBe(200);
  const json = (await response.json()) as SubjectResponseBody;
  return json.data;
}

async function insertSubjects(ownerId: string, count: number) {
  if (count <= 0) return;
  await db.insert(subjects).values(
    Array.from({ length: count }, (_, index) => ({
      userId: ownerId,
      name: `Bulk subject ${index}`,
    })),
  );
}

async function listSubjectsViaApi(body: Record<string, unknown> = {}) {
  const response = await request("/list", body);
  expect(response.status).toBe(200);
  return (await response.json()) as SubjectListResponse;
}

describe("subjects routes", () => {
  beforeEach(() => {
    sessionState.userId = null;
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("requires a session for every subject action", async () => {
    const id = crypto.randomUUID();
    const cases: Array<[string, Record<string, unknown>]> = [
      ["/list", {}],
      ["/create", { name: "Subject" }],
      ["/update", { id }],
      ["/delete", { id }],
    ];
    for (const [path, body] of cases) {
      expect((await request(path, body)).status).toBe(401);
    }
  });

  it("creates subjects without references and returns the stored item", async () => {
    const owner = await createTestUser();
    sessionState.userId = owner.id;

    const response = await request("/create", {
      name: "  Lead actor  ",
      description: "  Main character  ",
    });
    expect(response.status).toBe(200);
    const json = (await response.json()) as SubjectResponseBody;
    expect(json.success).toBe(true);
    expect(json.data).toMatchObject({
      name: "Lead actor",
      description: "Main character",
      refs: [],
    });
    expect(new Date(json.data.createdAt).getTime()).not.toBeNaN();
    expect(new Date(json.data.updatedAt).getTime()).not.toBeNaN();

    const [stored] = await db.select().from(subjects).where(eq(subjects.id, json.data.id));
    expect(stored).toMatchObject({
      userId: owner.id,
      name: "Lead actor",
      description: "Main character",
    });
    const refs = await db.select().from(subjectRefs).where(eq(subjectRefs.subjectId, json.data.id));
    expect(refs).toEqual([]);
  });

  it("stores references in array order and returns them sorted by sortOrder", async () => {
    const owner = await createTestUser();
    sessionState.userId = owner.id;

    const created = await createSubjectViaApi({
      name: "Hero",
      description: "Reference set",
      refs: [imageRef, videoRef],
    });

    expect(created.refs).toEqual([imageRef, videoRef]);
    const stored = await db
      .select()
      .from(subjectRefs)
      .where(eq(subjectRefs.subjectId, created.id))
      .orderBy(asc(subjectRefs.sortOrder));
    expect(stored.map((ref) => ref.mediaId)).toEqual(["media-image", "media-video"]);
    expect(stored.map((ref) => ref.sortOrder)).toEqual([0, 1]);
    expect(stored[0]).toMatchObject({ width: 1024, height: 768, mediaType: "image" });
    expect(stored[1]).toMatchObject({ mediaType: "video" });
    expect(stored[1].width).toBeNull();
    expect(stored[1].height).toBeNull();
  });

  it("lists only the owner's subjects newest first with ordered references", async () => {
    const owner = await createTestUser();
    const other = await createTestUser();
    sessionState.userId = owner.id;
    const first = await createSubjectViaApi({
      name: "First",
      refs: [videoRef, imageRef],
    });
    const second = await createSubjectViaApi({ name: "Second" });
    await db
      .update(subjects)
      .set({ updatedAt: new Date("2026-05-01T00:00:00.000Z") })
      .where(eq(subjects.id, first.id));
    await db
      .update(subjects)
      .set({ updatedAt: new Date("2026-05-02T00:00:00.000Z") })
      .where(eq(subjects.id, second.id));
    await insertSubjects(other.id, 1);

    sessionState.userId = owner.id;
    const json = await listSubjectsViaApi();

    expect(json.data.items.map((item) => item.id)).toEqual([second.id, first.id]);
    expect(json.data.items[1].refs.map((ref) => ref.mediaId)).toEqual([
      "media-video",
      "media-image",
    ]);
    expect(json.data.items.every((item) => item.id !== undefined)).toBe(true);
  });

  it("searches name and description case-insensitively", async () => {
    const owner = await createTestUser();
    sessionState.userId = owner.id;
    const reef = await createSubjectViaApi({
      name: "Coral reef",
      description: "Underwater scene",
    });
    const billboard = await createSubjectViaApi({
      name: "City street",
      description: "Neon REEF billboard",
    });
    const mountain = await createSubjectViaApi({ name: "Mountain", description: "Snow" });

    const byName = await listSubjectsViaApi({ query: "coral" });
    expect(byName.data.items.map((item) => item.id)).toEqual([reef.id]);

    const byDescription = await listSubjectsViaApi({ query: "reef" });
    expect(byDescription.data.items.map((item) => item.id).sort()).toEqual(
      [reef.id, billboard.id].sort(),
    );

    const uppercased = await listSubjectsViaApi({ query: "CORAL" });
    expect(uppercased.data.items.map((item) => item.id)).toEqual([reef.id]);

    const missing = await listSubjectsViaApi({ query: "no such subject" });
    expect(missing.data.items).toEqual([]);

    const blank = await listSubjectsViaApi({ query: "   " });
    expect(blank.data.items.map((item) => item.id).sort()).toEqual(
      [reef.id, billboard.id, mountain.id].sort(),
    );
  });

  it("updates fields and replaces the whole reference list", async () => {
    const owner = await createTestUser();
    sessionState.userId = owner.id;
    const created = await createSubjectViaApi({
      name: "Actor",
      description: "old description",
      refs: [imageRef, videoRef],
    });
    await db
      .update(subjects)
      .set({ updatedAt: new Date("2026-01-01T00:00:00.000Z") })
      .where(eq(subjects.id, created.id));

    const response = await request("/update", {
      id: created.id,
      name: "Updated actor",
      description: "",
      refs: [videoRef],
    });
    expect(response.status).toBe(200);
    const updated = (await response.json()) as SubjectResponseBody;
    expect(updated.data).toMatchObject({
      id: created.id,
      name: "Updated actor",
      description: "",
      refs: [videoRef],
    });
    expect(new Date(updated.data.updatedAt).getTime()).toBeGreaterThan(
      new Date("2026-01-01T00:00:00.000Z").getTime(),
    );

    const storedRefs = await db
      .select()
      .from(subjectRefs)
      .where(eq(subjectRefs.subjectId, created.id));
    expect(storedRefs.map((ref) => ref.mediaId)).toEqual(["media-video"]);

    // An explicit empty refs array clears the reference list.
    const cleared = await request("/update", { id: created.id, refs: [] });
    expect(cleared.status).toBe(200);
    expect(((await cleared.json()) as SubjectResponseBody).data.refs).toEqual([]);
    expect(
      await db.select().from(subjectRefs).where(eq(subjectRefs.subjectId, created.id)),
    ).toEqual([]);

    // Omitting fields keeps the current values.
    const renamed = await request("/update", { id: created.id, name: "Renamed only" });
    expect(renamed.status).toBe(200);
    expect(((await renamed.json()) as SubjectResponseBody).data).toMatchObject({
      name: "Renamed only",
      description: "",
      refs: [],
    });
  });

  it("hides and rejects another owner's subjects", async () => {
    const owner = await createTestUser();
    const other = await createTestUser();
    sessionState.userId = other.id;
    const foreign = await createSubjectViaApi({ name: "Foreign" });
    sessionState.userId = owner.id;
    const own = await createSubjectViaApi({ name: "Own" });

    const listed = await listSubjectsViaApi();
    expect(listed.data.items.map((item) => item.id)).toEqual([own.id]);

    expect((await request("/update", { id: foreign.id, name: "Hijack" })).status).toBe(404);
    expect((await request("/delete", { id: foreign.id })).status).toBe(404);
    expect((await request("/update", { id: crypto.randomUUID(), name: "Missing" })).status).toBe(
      404,
    );
    expect((await request("/delete", { id: crypto.randomUUID() })).status).toBe(404);

    const [stored] = await db.select().from(subjects).where(eq(subjects.id, foreign.id));
    expect(stored.name).toBe("Foreign");
  });

  it("deletes the subject and cascades its references", async () => {
    const owner = await createTestUser();
    sessionState.userId = owner.id;
    const created = await createSubjectViaApi({ name: "Disposable", refs: [imageRef, videoRef] });

    const response = await request("/delete", { id: created.id });
    expect(response.status).toBe(200);
    expect((await response.json()) as { success: boolean; data: { id: string } }).toMatchObject({
      success: true,
      data: { id: created.id },
    });

    expect(await db.select().from(subjects).where(eq(subjects.id, created.id))).toEqual([]);
    expect(
      await db.select().from(subjectRefs).where(eq(subjectRefs.subjectId, created.id)),
    ).toEqual([]);
  });

  it("rejects invalid subjects and references", async () => {
    const owner = await createTestUser();
    sessionState.userId = owner.id;

    expect((await request("/create", { name: "   " })).status).toBe(400);
    expect((await request("/create", { name: "x".repeat(81) })).status).toBe(400);
    expect((await request("/create", { name: "Long", description: "d".repeat(501) })).status).toBe(
      400,
    );
    expect((await request("/list", { query: "q".repeat(81) })).status).toBe(400);

    const nonCdnRef = { ...imageRef, url: "https://example.com/actor.png" };
    expect((await request("/create", { name: "Bad url", refs: [nonCdnRef] })).status).toBe(400);
    const lookalikeRef = { ...imageRef, url: "https://berryon.art.evil.com/actor.png" };
    expect((await request("/create", { name: "Lookalike", refs: [lookalikeRef] })).status).toBe(
      400,
    );
    const audioRef = { ...imageRef, mediaType: "audio" };
    expect((await request("/create", { name: "Bad type", refs: [audioRef] })).status).toBe(400);
    expect(
      (
        await request("/create", {
          name: "Too many",
          refs: Array.from({ length: 13 }, (_, index) => ({
            ...imageRef,
            mediaId: `media-${index}`,
          })),
        })
      ).status,
    ).toBe(400);
    expect((await request("/update", { id: "not-a-uuid", name: "Nope" })).status).toBe(400);

    const stored = await db.select().from(subjects).where(eq(subjects.userId, owner.id));
    expect(stored).toEqual([]);
  });

  it("allows the frozen maximum of 12 references", async () => {
    const owner = await createTestUser();
    sessionState.userId = owner.id;
    const created = await createSubjectViaApi({
      name: "Many refs",
      refs: Array.from({ length: 12 }, (_, index) => ({
        ...imageRef,
        mediaId: `media-${index}`,
      })),
    });
    expect(created.refs).toHaveLength(12);
    expect(created.refs.map((ref) => ref.mediaId)).toEqual(
      Array.from({ length: 12 }, (_, index) => `media-${index}`),
    );
  });

  it("enforces the 50-subject cap per owner", async () => {
    const owner = await createTestUser();
    const other = await createTestUser();
    sessionState.userId = owner.id;
    await insertSubjects(owner.id, 49);

    const fiftieth = await request("/create", { name: "Fiftieth" });
    expect(fiftieth.status).toBe(200);
    expect((await request("/create", { name: "Overflow" })).status).toBe(400);

    const owned = await db.select().from(subjects).where(eq(subjects.userId, owner.id));
    expect(owned).toHaveLength(50);

    // The cap is per owner, not global.
    sessionState.userId = other.id;
    expect((await request("/create", { name: "Other owner subject" })).status).toBe(200);
  });

  it("caps the list response at 100 items", async () => {
    const owner = await createTestUser();
    sessionState.userId = owner.id;
    // Bypass the API cap to prove the response limit still applies to stored rows.
    await insertSubjects(owner.id, 101);

    const json = await listSubjectsViaApi();
    expect(json.data.items).toHaveLength(100);
  });
});
