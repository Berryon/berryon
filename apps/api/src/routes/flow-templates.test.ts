import {
  flowTemplatePayloadSchema,
  MAX_FLOW_TEMPLATE_PAYLOAD_BYTES,
  PUBLIC_FLOW_TEMPLATES,
} from "@repo/shared";
import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "../db";
import { flowTemplates } from "../db/schema";
import { createTestUser } from "../test/setup";
import flowTemplatesRoute from "./flow-templates";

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
  app.route("/api/flow-templates", flowTemplatesRoute);
  return app;
}

function request(path: string, body: Record<string, unknown> = {}) {
  return createTestApp().request(`/api/flow-templates${path}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

interface TemplateSummaryResponse {
  id: string;
  name: string;
  description: string;
  nodeCount: number;
  edgeCount: number;
  createdAt: string;
  updatedAt: string;
}

interface TemplateDetailResponse extends TemplateSummaryResponse {
  payload: unknown;
}

interface TemplateListResponse {
  success: boolean;
  data: { items: TemplateSummaryResponse[] };
}

interface TemplateResponseBody {
  success: boolean;
  data: TemplateDetailResponse;
}

function makeNode(id: string, overrides: Record<string, unknown> = {}) {
  return {
    id,
    type: "image",
    position: { x: 0, y: 0 },
    title: "",
    media: null,
    draft: { prompt: "", count: 1 },
    origin: null,
    ...overrides,
  };
}

/** Valid payload parsed through the frozen shared schema. */
function makePayload(nodeCount = 1, edgeCount = 0) {
  const ids = Array.from({ length: nodeCount }, (_, index) => `node-${index}`);
  return flowTemplatePayloadSchema.parse({
    nodes: ids.map((id) => makeNode(id)),
    edges: Array.from({ length: edgeCount }, (_, index) => ({
      id: `edge-${index}`,
      source: ids[index % ids.length],
      target: ids[(index + 1) % ids.length],
    })),
    runs: [],
  });
}

async function createTemplateViaApi(body: Record<string, unknown>) {
  const response = await request("/create", body);
  expect(response.status).toBe(200);
  const json = (await response.json()) as TemplateResponseBody;
  return json.data;
}

async function listTemplatesViaApi() {
  const response = await request("/list", {});
  expect(response.status).toBe(200);
  return (await response.json()) as TemplateListResponse;
}

async function insertTemplates(ownerId: string, count: number) {
  if (count <= 0) return;
  const payload = makePayload();
  await db.insert(flowTemplates).values(
    Array.from({ length: count }, (_, index) => ({
      userId: ownerId,
      name: `Bulk template ${index}`,
      description: "",
      nodeCount: 1,
      edgeCount: 0,
      payload,
    })),
  );
}

describe("flow templates routes", () => {
  beforeEach(() => {
    sessionState.userId = null;
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("requires a session for every template action", async () => {
    const id = crypto.randomUUID();
    const cases: Array<[string, Record<string, unknown>]> = [
      ["/list", {}],
      ["/create", { name: "Template", payload: makePayload() }],
      ["/get", { id }],
      ["/update", { id }],
      ["/delete", { id }],
    ];
    for (const [path, body] of cases) {
      expect((await request(path, body)).status).toBe(401);
    }
  });

  it("creates a template with summary counts and the full payload", async () => {
    const owner = await createTestUser();
    sessionState.userId = owner.id;
    const payload = makePayload(2, 1);

    const response = await request("/create", {
      name: "  Hero template  ",
      description: "  Two nodes  ",
      payload,
    });
    expect(response.status).toBe(200);
    const json = (await response.json()) as TemplateResponseBody;
    expect(json.data).toMatchObject({
      name: "Hero template",
      description: "Two nodes",
      nodeCount: 2,
      edgeCount: 1,
    });
    expect(json.data.payload).toEqual(payload);
    expect(new Date(json.data.createdAt).getTime()).not.toBeNaN();
    expect(new Date(json.data.updatedAt).getTime()).not.toBeNaN();

    const [stored] = await db
      .select()
      .from(flowTemplates)
      .where(eq(flowTemplates.id, json.data.id));
    expect(stored).toMatchObject({
      userId: owner.id,
      name: "Hero template",
      description: "Two nodes",
      nodeCount: 2,
      edgeCount: 1,
    });
    expect(stored.payload).toEqual(payload);
  });

  it("lists summaries newest first without payloads", async () => {
    const owner = await createTestUser();
    const other = await createTestUser();
    sessionState.userId = owner.id;
    const first = await createTemplateViaApi({
      name: "First",
      description: "one",
      payload: makePayload(1),
    });
    const second = await createTemplateViaApi({
      name: "Second",
      payload: makePayload(2, 1),
    });
    await db
      .update(flowTemplates)
      .set({ updatedAt: new Date("2026-05-01T00:00:00.000Z") })
      .where(eq(flowTemplates.id, first.id));
    await db
      .update(flowTemplates)
      .set({ updatedAt: new Date("2026-05-02T00:00:00.000Z") })
      .where(eq(flowTemplates.id, second.id));
    await insertTemplates(other.id, 1);

    sessionState.userId = owner.id;
    const json = await listTemplatesViaApi();

    expect(json.data.items.map((item) => item.id)).toEqual([second.id, first.id]);
    const [summary] = json.data.items;
    expect(Object.keys(summary).sort()).toEqual([
      "createdAt",
      "description",
      "edgeCount",
      "id",
      "name",
      "nodeCount",
      "updatedAt",
    ]);
    expect(summary).not.toHaveProperty("payload");
    expect(summary).toMatchObject({ name: "Second", nodeCount: 2, edgeCount: 1 });
  });

  it("returns one owner template with its payload", async () => {
    const owner = await createTestUser();
    const other = await createTestUser();
    sessionState.userId = owner.id;
    const payload = makePayload(2, 1);
    const created = await createTemplateViaApi({ name: "Detailed", description: "d", payload });

    const response = await request("/get", { id: created.id });
    expect(response.status).toBe(200);
    const json = (await response.json()) as TemplateResponseBody;
    expect(json.data).toMatchObject({
      id: created.id,
      name: "Detailed",
      description: "d",
      nodeCount: 2,
      edgeCount: 1,
    });
    expect(json.data.payload).toEqual(payload);

    expect((await request("/get", { id: crypto.randomUUID() })).status).toBe(404);

    sessionState.userId = other.id;
    expect((await request("/get", { id: created.id })).status).toBe(404);
  });

  it("updates name and description while leaving the payload immutable", async () => {
    const owner = await createTestUser();
    sessionState.userId = owner.id;
    const payload = makePayload(2, 1);
    const created = await createTemplateViaApi({ name: "Original", description: "old", payload });
    await db
      .update(flowTemplates)
      .set({ updatedAt: new Date("2026-01-01T00:00:00.000Z") })
      .where(eq(flowTemplates.id, created.id));

    const response = await request("/update", {
      id: created.id,
      name: "Renamed",
      description: "",
    });
    expect(response.status).toBe(200);
    const updated = (await response.json()) as { data: TemplateSummaryResponse };
    expect(updated.data).toMatchObject({ id: created.id, name: "Renamed", description: "" });
    expect(updated.data).not.toHaveProperty("payload");
    expect(new Date(updated.data.updatedAt).getTime()).toBeGreaterThan(
      new Date("2026-01-01T00:00:00.000Z").getTime(),
    );

    const [stored] = await db.select().from(flowTemplates).where(eq(flowTemplates.id, created.id));
    expect(stored).toMatchObject({
      name: "Renamed",
      description: "",
      nodeCount: 2,
      edgeCount: 1,
    });
    expect(stored.payload).toEqual(payload);

    // Omitting a field keeps its current value.
    const kept = (await (
      await request("/update", { id: created.id, description: "new description" })
    ).json()) as { data: TemplateSummaryResponse };
    expect(kept.data).toMatchObject({ name: "Renamed", description: "new description" });
  });

  it("hides and rejects another owner's templates", async () => {
    const owner = await createTestUser();
    const other = await createTestUser();
    sessionState.userId = other.id;
    const foreign = await createTemplateViaApi({ name: "Foreign", payload: makePayload() });
    sessionState.userId = owner.id;
    const own = await createTemplateViaApi({ name: "Own", payload: makePayload() });

    const listed = await listTemplatesViaApi();
    expect(listed.data.items.map((item) => item.id)).toEqual([own.id]);

    expect((await request("/get", { id: foreign.id })).status).toBe(404);
    expect((await request("/update", { id: foreign.id, name: "Hijack" })).status).toBe(404);
    expect((await request("/delete", { id: foreign.id })).status).toBe(404);
    expect((await request("/get", { id: crypto.randomUUID() })).status).toBe(404);

    const [storedForeign] = await db
      .select()
      .from(flowTemplates)
      .where(eq(flowTemplates.id, foreign.id));
    expect(storedForeign.name).toBe("Foreign");
  });

  it("deletes the owner's template", async () => {
    const owner = await createTestUser();
    sessionState.userId = owner.id;
    const created = await createTemplateViaApi({ name: "Disposable", payload: makePayload() });

    const response = await request("/delete", { id: created.id });
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      success: true,
      data: { id: created.id },
    });
    expect(await db.select().from(flowTemplates).where(eq(flowTemplates.id, created.id))).toEqual(
      [],
    );

    expect((await request("/delete", { id: created.id })).status).toBe(404);
  });

  it("rejects invalid template input", async () => {
    const owner = await createTestUser();
    sessionState.userId = owner.id;
    const payload = makePayload();
    const tooManyNodes = {
      nodes: Array.from({ length: 51 }, (_, index) => makeNode(`node-${index}`)),
      edges: [],
      runs: [],
    };
    const tooManyEdges = {
      nodes: [makeNode("a"), makeNode("b")],
      edges: Array.from({ length: 101 }, (_, index) => ({
        id: `edge-${index}`,
        source: "a",
        target: "b",
      })),
      runs: [],
    };

    const invalidBodies: Array<Record<string, unknown>> = [
      { name: "" },
      { name: "   " },
      { name: "x".repeat(81) },
      { name: "Long", description: "d".repeat(501) },
      { name: "Empty", payload: { nodes: [], edges: [], runs: [] } },
      { name: "Too many nodes", payload: tooManyNodes },
      { name: "Too many edges", payload: tooManyEdges },
      { name: "Malformed node", payload: { nodes: [{ id: "only-id" }], edges: [], runs: [] } },
    ];
    for (const body of invalidBodies) {
      expect((await request("/create", body)).status).toBe(400);
    }
    expect((await request("/create", { name: "Missing payload" })).status).toBe(400);

    const id = crypto.randomUUID();
    expect((await request("/get", { id: "not-a-uuid" })).status).toBe(400);
    expect((await request("/update", { id: "not-a-uuid", name: "Nope" })).status).toBe(400);
    expect((await request("/delete", { id: "not-a-uuid" })).status).toBe(400);

    expect(await db.select().from(flowTemplates).where(eq(flowTemplates.userId, owner.id))).toEqual(
      [],
    );
    expect((await request("/create", { name: "Valid", payload })).status).toBe(200);
    expect((await request("/get", { id })).status).toBe(404);
  });

  it("accepts the frozen payload boundaries", async () => {
    const owner = await createTestUser();
    sessionState.userId = owner.id;
    const fiftyNodes = flowTemplatePayloadSchema.parse({
      nodes: Array.from({ length: 50 }, (_, index) => makeNode(`node-${index}`)),
      edges: [],
      runs: [],
    });
    const maxEdges = makePayload(2, 100);

    const nodeBoundary = await createTemplateViaApi({ name: "Fifty nodes", payload: fiftyNodes });
    expect(nodeBoundary.nodeCount).toBe(50);
    const edgeBoundary = await createTemplateViaApi({ name: "Hundred edges", payload: maxEdges });
    expect(edgeBoundary.edgeCount).toBe(100);
  });

  it("rejects payloads over the serialized size limit", async () => {
    const owner = await createTestUser();
    sessionState.userId = owner.id;
    const oversized = flowTemplatePayloadSchema.parse({
      nodes: Array.from({ length: 20 }, (_, index) =>
        makeNode(`node-${index}`, { type: "text", text: "x".repeat(12_000) }),
      ),
      edges: [],
      runs: [],
    });
    expect(JSON.stringify(oversized).length).toBeGreaterThan(MAX_FLOW_TEMPLATE_PAYLOAD_BYTES);

    const response = await request("/create", { name: "Huge", payload: oversized });
    expect(response.status).toBe(400);
    expect(await db.select().from(flowTemplates).where(eq(flowTemplates.userId, owner.id))).toEqual(
      [],
    );
  });

  it("rejects multibyte payloads whose character count fits but UTF-8 bytes exceed the limit", async () => {
    const owner = await createTestUser();
    sessionState.userId = owner.id;
    // 6 * 12000 Chinese chars = 72000 UTF-16 code units (under 200k chars) but ~216k UTF-8 bytes.
    const multibyte = flowTemplatePayloadSchema.parse({
      nodes: Array.from({ length: 6 }, (_, index) =>
        makeNode(`node-${index}`, { type: "text", text: "中".repeat(12_000) }),
      ),
      edges: [],
      runs: [],
    });
    const serialized = JSON.stringify(multibyte);
    expect(serialized.length).toBeLessThanOrEqual(MAX_FLOW_TEMPLATE_PAYLOAD_BYTES);
    expect(Buffer.byteLength(serialized, "utf8")).toBeGreaterThan(MAX_FLOW_TEMPLATE_PAYLOAD_BYTES);

    const response = await request("/create", { name: "Multibyte", payload: multibyte });
    expect(response.status).toBe(400);
    expect(await db.select().from(flowTemplates).where(eq(flowTemplates.userId, owner.id))).toEqual(
      [],
    );
  });

  it("enforces the 50-template cap per owner", async () => {
    const owner = await createTestUser();
    const other = await createTestUser();
    sessionState.userId = owner.id;
    await insertTemplates(owner.id, 49);

    expect((await request("/create", { name: "Fiftieth", payload: makePayload() })).status).toBe(
      200,
    );
    expect((await request("/create", { name: "Overflow", payload: makePayload() })).status).toBe(
      400,
    );

    const owned = await db.select().from(flowTemplates).where(eq(flowTemplates.userId, owner.id));
    expect(owned).toHaveLength(50);

    // The cap is per owner, not global.
    sessionState.userId = other.id;
    expect((await request("/create", { name: "Other owner", payload: makePayload() })).status).toBe(
      200,
    );
  });

  it("caps the list response at 100 items", async () => {
    const owner = await createTestUser();
    sessionState.userId = owner.id;
    // Bypass the API cap to prove the response limit still applies to stored rows.
    await insertTemplates(owner.id, 101);

    const json = await listTemplatesViaApi();
    expect(json.data.items).toHaveLength(100);
  });
});

interface PublicTemplateResponseItem {
  id: string;
  name: string;
  description: string;
  nameKey: string;
  descriptionKey: string;
  category: string;
  categoryKey: string;
  payload: {
    nodes: { id: string }[];
    edges: { source: string; target: string }[];
    runs: unknown[];
  };
}

describe("POST /api/flow-templates/public", () => {
  it("serves the curated public templates anonymously with self-contained payloads", async () => {
    sessionState.userId = null;
    const response = await request("/public");
    expect(response.status).toBe(200);
    const json = (await response.json()) as {
      success: boolean;
      data: { items: PublicTemplateResponseItem[] };
    };
    expect(json.success).toBe(true);
    const { items } = json.data;

    expect(items.map((item) => item.id)).toEqual([
      "builtin-product-triple",
      "builtin-poster-copy",
      "builtin-reference-remix",
    ]);
    // One source of truth: the endpoint returns exactly the shared curation (no DB copy).
    expect(items).toEqual(JSON.parse(JSON.stringify(PUBLIC_FLOW_TEMPLATES)));

    for (const item of items) {
      expect(item.nameKey.startsWith("template.")).toBe(true);
      expect(item.descriptionKey.startsWith("template.")).toBe(true);
      expect(item.categoryKey.startsWith("template.category")).toBe(true);
      expect(item.payload.runs).toEqual([]);
      expect(item.payload.nodes.length).toBeGreaterThanOrEqual(2);

      const nodeIds = new Set(item.payload.nodes.map((node) => node.id));
      for (const edge of item.payload.edges) {
        expect(nodeIds.has(edge.source)).toBe(true);
        expect(nodeIds.has(edge.target)).toBe(true);
      }
      expect(flowTemplatePayloadSchema.safeParse(item.payload).success).toBe(true);
    }
  });

  it("does not read or write owner template rows", async () => {
    sessionState.userId = null;
    const before = await db.select().from(flowTemplates);
    expect((await request("/public")).status).toBe(200);
    expect(await db.select().from(flowTemplates)).toHaveLength(before.length);
  });
});
