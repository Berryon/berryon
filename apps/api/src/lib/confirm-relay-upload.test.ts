import { once } from "node:events";
import { createServer, type IncomingHttpHeaders } from "node:http";
import { buffer } from "node:stream/consumers";
import { BERRYON_ACCOUNT_LIMITS } from "@repo/shared";
import { Hono } from "hono";
import { afterEach, expect, it, vi } from "vitest";
import { getDb } from "../db";
import { aiImages, assetFolderDeleteReceipts, assets } from "../db/schema";
import { servicesMiddleware } from "../middleware/services";
import videos from "../routes/ai-videos/presign";
import { presignRoute as library } from "../routes/assets/presign";
import { R2Service } from "../services/r2.service";
import { createTestProject, createTestUser } from "../test/setup";
import { resetR2Clients } from "./r2";
import { incrementCanvasUpload } from "./storage-service";
import { getUploadRelay, moveRelayObject, UploadRelayError } from "./upload-relay";

const session = vi.hoisted(() => vi.fn());
vi.mock("./mock-session", () => ({ getSessionOrMock: session }));

const bytes = Buffer.alloc(256 * 1024, 42);
const token = "local-runtime-credential-for-test-only";
let server: ReturnType<typeof createServer>;
afterEach(() => {
  server?.closeAllConnections();
  server?.close();
  resetR2Clients();
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

async function fixture(route: "assets" | "videos", runtimeStatus = 200) {
  const user = await createTestUser();
  const project = await createTestProject(user.id);
  session.mockResolvedValue({ user });
  const key =
    route === "assets" ? `assets/${user.id}/clip.mp4` : `projects/${project.id}/videos/clip.mp4`;
  const primary = new Map<string, Buffer>();
  const calls: { body: Record<string, string>; authorization?: string }[] = [];
  const puts: IncomingHttpHeaders[] = [];
  const deleted: string[] = [];
  let simultaneous = 0;
  let peak = 0;
  server = createServer(async (req, res) => {
    const path = req.url!.split("?")[0];
    if (path === "/internal/relay-import") {
      const body = JSON.parse((await buffer(req)).toString());
      calls.push({ body, authorization: req.headers.authorization });
      const existing = primary.get(body.key);
      if (runtimeStatus === 200 && !existing) primary.set(body.key, bytes);
      const status = existing && existing.length !== bytes.length ? 409 : runtimeStatus;
      res
        .writeHead(status)
        .end(JSON.stringify({ ok: status === 200, created: !existing, size: bytes.length }));
      return;
    }
    const source = path.startsWith("/relay/uploads/");
    const objectKey = path.replace(/^\/(relay\/uploads|primary)\//, "");
    if (req.method === "DELETE") {
      deleted.push(path);
      if (!source) primary.delete(objectKey);
      res.writeHead(204).end();
      return;
    }
    if (req.method === "PUT") {
      puts.push(req.headers);
      if (primary.has(objectKey)) res.writeHead(412).end();
      else {
        primary.set(objectKey, await buffer(req));
        res.writeHead(200).end();
      }
      return;
    }
    const data = source ? bytes : primary.get(objectKey);
    if (!data) {
      res.writeHead(404).end();
      return;
    }
    res.writeHead(200, { "content-length": data.length });
    if (req.method === "HEAD") {
      res.end();
      return;
    }
    peak = Math.max(peak, ++simultaneous);
    setTimeout(() => {
      simultaneous--;
      res.end(data);
    }, 25);
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Missing test port");
  const endpoint = `http://127.0.0.1:${address.port}`;
  for (const [name, value] of Object.entries({
    UPLOAD_RELAY_ENDPOINT: "https://fast.test",
    UPLOAD_RELAY_READ_ENDPOINT: endpoint,
    UPLOAD_RELAY_BUCKET: "relay",
    UPLOAD_RELAY_ACCESS_KEY_ID: "test",
    UPLOAD_RELAY_SECRET_ACCESS_KEY: "test",
    UPLOAD_RELAY_REGION: "us-east-1",
    GENERATION_RUNTIME_URL: endpoint,
    GENERATION_RUNTIME_SERVICE_TOKEN: token,
    S3_ENDPOINT: endpoint,
    S3_BUCKET_NAME: "primary",
    S3_ACCESS_KEY_ID: "test",
    S3_SECRET_ACCESS_KEY: "test",
    S3_FORCE_PATH_STYLE: "true",
  }))
    vi.stubEnv(name, value);
  const app = new Hono()
    .use("*", servicesMiddleware({ r2Service: new R2Service() }))
    .route("/assets", library)
    .route("/videos", videos);
  const confirm = (overrides: object = {}) =>
    app.request(`/${route}/confirm`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        projectId: project.id,
        key,
        filename: "clip.mp4",
        contentType: "video/mp4",
        fileSize: bytes.length,
        width: 3,
        height: 4,
        duration: 1,
        ...overrides,
      }),
    });
  return { key, user, primary, confirm, calls, puts, deleted, endpoint, peak: () => peak };
}

it.each(["assets", "videos"] as const)(
  "imports %s via runtime once across concurrent and repeated confirmations",
  async (route) => {
    const f = await fixture(route);
    vi.stubEnv("UPLOAD_RELAY_AUDIENCE", "off");
    const responses = await Promise.all([f.confirm(), f.confirm()]);
    expect(responses.map((r) => r.status).sort()).toEqual([200, 201]);
    expect((await f.confirm()).status).toBe(200);
    expect(f.calls).toEqual([
      {
        authorization: `Bearer ${token}`,
        body: {
          key: f.key,
          contentType: "video/mp4",
          size: bytes.length,
          sourceUrl: expect.any(String),
        },
      },
    ]);
    const url = new URL(f.calls[0].body.sourceUrl);
    expect(url.origin).toBe(f.endpoint);
    expect(url.pathname).toBe(`/relay/uploads/${f.key}`);
    expect(url.searchParams.get("X-Amz-Expires")).toBe("600");
    expect(f.puts).toHaveLength(0);
    expect(f.deleted).toEqual([`/relay/uploads/${f.key}`]);
    expect(f.primary.has(f.key)).toBe(true);
  },
);

it.each(["assets", "videos"] as const)(
  "streams %s unchanged via a conditional PUT when runtime fails",
  async (route) => {
    const f = await fixture(route, 503);
    expect((await f.confirm()).status).toBe(201);
    expect(f.calls).toHaveLength(1);
    expect(f.puts).toEqual([
      expect.objectContaining({
        "content-length": String(bytes.length),
        "if-none-match": "*",
        "content-type": "video/mp4",
      }),
    ]);
    expect(f.primary.get(f.key)?.equals(bytes)).toBe(true);
  },
);

it("keeps at most two streams active and protects objects created during the move", async () => {
  const f = await fixture("assets");
  vi.stubEnv("GENERATION_RUNTIME_URL", "");
  const move = (key: string) =>
    moveRelayObject(getUploadRelay()!, key, "video/mp4", bytes.length, bytes.length);
  await Promise.all([0, 1, 2, 3].map((i) => move(f.key + i)));
  expect(f.peak()).toBe(2);
  f.primary.set(f.key, Buffer.from("direct"));
  expect(await move(f.key)).toBe("existing");
  expect(f.primary.get(f.key)?.toString()).toBe("direct");
});

it("never deletes or restreams an object that another confirmation stored first", async () => {
  const f = await fixture("assets");
  const database = getDb();
  for (const stored of [bytes, Buffer.from("direct")]) {
    f.primary.delete(f.key);
    vi.spyOn(R2Service.prototype, "headObject").mockImplementationOnce(async () => {
      f.primary.set(f.key, stored);
      return null;
    });
    vi.spyOn(database, "transaction").mockRejectedValueOnce(new Error("Forced rollback"));
    expect((await f.confirm()).status).toBe(500);
    expect(f.primary.get(f.key)).toBe(stored);
  }
  expect(f.calls).toHaveLength(2);
  expect(f.puts).toHaveLength(0);
  expect(f.deleted).toHaveLength(0);
});

it("gives up at the deadline, also while waiting for a free stream, and frees every slot", async () => {
  const f = await fixture("assets");
  vi.stubEnv("GENERATION_RUNTIME_URL", "");
  vi.spyOn(console, "warn").mockImplementation(() => {});
  const relay = getUploadRelay()!;
  const move = (key: string, deadline?: AbortSignal) =>
    moveRelayObject(relay, f.key + key, "video/mp4", bytes.length, bytes.length, deadline);
  const late = new AbortController();
  const running = [move("a"), move("b")];
  await vi.waitFor(() => expect(f.peak()).toBe(2));
  const waiting = move("c", late.signal);
  const refused = expect(waiting).rejects.toBeInstanceOf(UploadRelayError);
  setTimeout(() => late.abort(), 5);
  await refused;
  expect(await Promise.all(running)).toEqual(["created", "created"]);
  expect(await Promise.all([move("d"), move("e"), move("f")])).toEqual(Array(3).fill("created"));
  expect(f.primary.has(`${f.key}c`)).toBe(false);
});

it("does not move foreign or mismatched data and preserves existing objects", async () => {
  const f = await fixture("assets");
  expect((await f.confirm({ key: "assets/someone-else/clip.mp4" })).status).toBe(403);
  expect((await f.confirm({ fileSize: bytes.length - 1 })).status).toBe(400);
  expect(await moveRelayObject(getUploadRelay()!, f.key, "video/mp4", bytes.length, 1)).toBe(
    "invalid",
  );
  f.primary.set(f.key, bytes);
  expect((await f.confirm()).status).toBe(201);
  expect((await f.confirm({ contentType: "image/png" })).status).toBe(409);
  expect(f.calls).toHaveLength(0);
  expect(f.deleted).toHaveLength(0);
});

it("removes an imported object rejected by a folder deletion receipt", async () => {
  const f = await fixture("assets");
  await getDb()
    .insert(assetFolderDeleteReceipts)
    .values({
      folderId: crypto.randomUUID(),
      userId: f.user.id,
      objectKeys: [f.key],
      folderCount: 1,
      assetCount: 1,
    });
  expect((await f.confirm()).status).toBe(409);
  expect(f.calls).toHaveLength(1);
  expect(f.primary.size).toBe(0);
  expect(await getDb().select().from(assets)).toEqual([]);
});

it("removes a streamed video rejected at quota", async () => {
  const f = await fixture("videos", 500);
  await incrementCanvasUpload(f.user.id, BERRYON_ACCOUNT_LIMITS.workspaceStorageLimitBytes);
  expect((await f.confirm()).status).toBe(402);
  expect(f.puts).toHaveLength(1);
  expect(f.primary.size).toBe(0);
  expect(await getDb().select().from(aiImages)).toEqual([]);
});

it.each(["TimeoutError", "network", "wrong-size"])(
  "falls back on %s without trusting a partial runtime response",
  async (failure) => {
    const f = await fixture("assets");
    const runtime = vi.spyOn(globalThis, "fetch").mockImplementationOnce(async () => {
      if (failure === "wrong-size") return Response.json({ ok: true, size: 1 });
      throw new DOMException("Import unavailable", failure);
    });
    expect((await f.confirm()).status).toBe(201);
    expect(runtime).toHaveBeenCalledTimes(1);
    expect(f.puts).toHaveLength(1);
    expect(f.primary.get(f.key)?.equals(bytes)).toBe(true);
  },
);

it("moves before the transaction and cleans up a rollback before retry", async () => {
  const f = await fixture("assets");
  const database = getDb();
  const transaction = database.transaction.bind(database);
  let movedBeforeTransaction = false;
  vi.spyOn(database, "transaction").mockImplementationOnce(async (callback, config) => {
    movedBeforeTransaction = f.primary.has(f.key);
    return transaction(async (tx) => {
      await callback(tx);
      throw new Error("Forced rollback");
    }, config);
  });
  expect((await f.confirm()).status).toBe(500);
  expect(movedBeforeTransaction).toBe(true);
  expect(f.primary.size).toBe(0);
  expect(f.deleted).toEqual([`/primary/${f.key}`]);
  expect((await f.confirm()).status).toBe(201);
});
