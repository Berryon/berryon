import { type ChildProcess, fork } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";
import type { GenerationTaskStatusUpdate, GenerationTaskSummary } from "@repo/shared";
import sharp from "sharp";
import { afterAll, afterEach, beforeAll, expect, it, vi } from "vitest";

const token = "desktop-worker-test-token";
const apiKey = "fake-apimart-key";
let root: string;
let child: ChildProcess;
let logs = "";
let origin: string;
let cookie: string;
let projectId: string;
let baseUrl: string;
const media = {
  image: await sharp({ create: { width: 64, height: 36, channels: 3, background: "blue" } })
    .png()
    .toBuffer(),
  video: await readFile(new URL("./fixtures/desktop.mp4", import.meta.url)),
};
type Kind = keyof typeof media;
const submitted = new Map<string, Kind>();
const polls = new Set<string>();
let failNext = false;
let holdSubmission = false;
let gate: Promise<void> | undefined;
let release: () => void;

function holdResults() {
  polls.clear();
  gate = new Promise<void>((resolve) => {
    release = resolve;
  });
}

const provider = createServer(async (req, res) => {
  const url = new URL(req.url!, baseUrl);
  const send = (data: unknown) => {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ code: 200, data }));
  };
  if (url.pathname.startsWith("/v1/") && req.headers.authorization !== `Bearer ${apiKey}`) {
    res.writeHead(401).end();
    return;
  }
  const submit = /^\/v1\/(image|video)s\/generations$/.exec(url.pathname);
  if (req.method === "POST" && submit) {
    req.resume();
    const id = crypto.randomUUID();
    submitted.set(id, submit[1] as Kind);
    if (holdSubmission) await gate;
    return send([{ task_id: id }]);
  }
  const id = url.pathname.split("/").at(-1)!;
  const kind = submitted.get(id);
  if (!kind || req.method !== "GET") {
    res.writeHead(404).end();
    return;
  }
  if (url.pathname === `/v1/tasks/${id}`) {
    polls.add(id);
    await gate;
    if (failNext) {
      failNext = false;
      return send({
        status: "failed",
        error: { type: "task_failed", reason: "invalid_parameter", message: "Bad input" },
      });
    }
    return send({
      status: "completed",
      result: { [`${kind}s`]: [{ url: [`${baseUrl}/output/${id}`] }] },
    });
  }
  if (url.pathname === `/output/${id}`) {
    res
      .writeHead(200, { "Content-Type": kind === "image" ? "image/png" : "video/mp4" })
      .end(media[kind]);
    return;
  }
  res.writeHead(404).end();
});

function message(timeout = 10000) {
  return once(child, "message", { signal: AbortSignal.timeout(timeout) }).then(([value]) => value);
}

async function boot() {
  child = fork(new URL("./desktop-worker.ts", import.meta.url), [root, token], {
    execArgv: ["--import", "tsx"],
    silent: true,
    env: {
      PATH: process.env.PATH,
      GENERATION_WORKER_POLL_INTERVAL_MS: "50",
      GENERATION_TASK_HEARTBEAT_INTERVAL_MS: "250",
      GENERATION_TASK_STALE_AFTER_MS: "3000",
    },
  });
  const record = (chunk: Buffer) => {
    logs += chunk.toString();
  };
  child.stdout!.on("data", record);
  child.stderr!.on("data", record);
  origin = await Promise.race([
    message(50000),
    once(child, "exit").then(() => {
      throw new Error(logs);
    }),
  ]).catch((cause) => {
    child.kill("SIGKILL");
    throw new Error(`Desktop startup failed: ${logs}`, { cause });
  });
  cookie = "";
  const login = await request("/api/auth/sign-in/local-workspace", {});
  cookie = login.headers.get("set-cookie")!.split(";")[0];
  await login.json();
}

async function request(route: string, body?: object, method = body ? "POST" : "GET") {
  const response = await fetch(origin + route, {
    method,
    headers: {
      Origin: origin,
      Cookie: cookie,
      "x-berryon-desktop-token": token,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(12000),
  });
  if (!response.ok) throw new Error(`${route} ${response.status} ${await response.text()}`);
  return response;
}

async function api<T>(route: string, body?: object, method?: string): Promise<T> {
  const response = await request(`/api/${route}`, body, method);
  return ((await response.json()) as { data: T }).data;
}

function configureProvider() {
  return api("byok", { apimartApiKey: apiKey, apimartBaseUrl: baseUrl }, "PUT");
}

beforeAll(async () => {
  root = await mkdtemp(path.join(tmpdir(), "desktop-worker-"));
  provider.listen(0, "127.0.0.1");
  await once(provider, "listening");
  const address = provider.address();
  if (!address || typeof address === "string") throw new Error("No provider port");
  baseUrl = `http://127.0.0.1:${address.port}`;
  await boot();
  await configureProvider();
  projectId = (await api<{ id: string }>("projects", { name: "Desktop worker" })).id;
}, 65000);
afterEach(({ task }) => {
  if (gate) release();
  gate = undefined;
  holdSubmission = false;
  failNext = false;
  if (task.result?.state === "fail") console.error(logs);
  expect(logs).not.toMatch(/deadlock guard|Desktop Worker\] Error|Failed to update heartbeat/);
});
afterAll(async () => {
  provider.closeAllConnections();
  provider.close();
  try {
    if (child?.connected) {
      const exit = once(child, "exit", { signal: AbortSignal.timeout(6000) });
      child.send("shutdown");
      expect((await exit)[0]).toBe(0);
    }
  } finally {
    child?.kill("SIGKILL");
    if (root) await rm(root, { recursive: true, force: true });
  }
});

async function submit(kind: Kind = "image") {
  const params =
    kind === "image"
      ? { model: "seedream-4.5", aspectRatio: "1:1", imageSize: "2K" }
      : { model: "seedance-2.0-fast", duration: 5, aspectRatio: "16:9", resolution: "720p" };
  const { task } = await api<{ task: GenerationTaskSummary }>(
    kind === "image" ? "ai-images/generate" : "ai-images/video",
    { projectId, prompt: `Blue sky ${crypto.randomUUID()}`, ...params },
  );
  expect(task.provider).toBe("apimart");
  return task.id;
}

function statuses(taskIds: string[]) {
  return api<{ tasks: GenerationTaskStatusUpdate[] }>("generation-tasks/status", { taskIds });
}

async function status(id: string) {
  const { tasks } = await statuses([id]);
  expect(tasks[0]?.id).toBe(id);
  return tasks[0];
}

const wait = { timeout: 10000, interval: 50 };
async function terminal(id: string) {
  return vi.waitUntil(async () => {
    const task = await status(id);
    return task.status === "running" || task.status === "queued" ? undefined : task;
  }, wait);
}

async function expectEvent(
  stream: Response,
  task: GenerationTaskStatusUpdate,
  scope: "user" | "project",
) {
  const reader = stream.body!.pipeThrough(new TextDecoderStream()).getReader();
  const kind = scope === "project" ? "generation_task" : "generation_task_user";
  let pending = "";
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) throw new Error(`${scope} stream closed`);
      const parts = (pending + value).split("\n\n");
      pending = parts.pop()!;
      for (const part of parts) {
        if (!part.startsWith(`event: ${kind}\n`)) continue;
        const event = JSON.parse(part.split("data: ")[1]);
        if (event.taskId === task.id && event.status === task.status) {
          expect(event).toMatchObject(
            scope === "project" ? { projectId } : { userId: task.userId },
          );
          return;
        }
      }
    }
  } finally {
    await reader.cancel().catch(() => undefined);
  }
}

it.each(["image", "video"] as const)(
  "delivers %s through project and user SSE and local media",
  async (kind) => {
    const project = await request(`/api/projects/${projectId}/events`);
    const user = await request("/api/generation-tasks/events");
    const id = await submit(kind);
    const task = await terminal(id);
    expect(task).toMatchObject({
      status: "succeeded",
      attemptCount: 1,
      results: [{ mediaType: kind }],
    });
    expect(submitted.get(task.providerRequestId!)).toBe(kind);
    const url = new URL(task.results![0].url);
    expect(url.origin).toBe(origin);
    expect(url.pathname).toMatch(/^\/media\//);
    expect(await readFile(path.join(root, decodeURIComponent(url.pathname)))).toEqual(media[kind]);
    expect(Buffer.from(await (await request(url.pathname)).arrayBuffer())).toEqual(media[kind]);
    await Promise.all([expectEvent(project, task, "project"), expectEvent(user, task, "user")]);
  },
);

it("reports a terminal provider error and completes a user retry", async () => {
  const user = await request("/api/generation-tasks/events");
  failNext = true;
  const count = submitted.size;
  const id = await submit();
  const failure = await terminal(id);
  expect(failure).toMatchObject({
    status: "failed",
    errorCode: "PROVIDER_INVALID_REQUEST",
    attemptCount: 1,
  });
  await expectEvent(user, failure, "user");
  expect(submitted.size).toBe(count + 1);
  const retry = () =>
    api<{ tasks: GenerationTaskSummary[] }>("generation-tasks/retry", {
      taskIds: [id],
      requestId: crypto.randomUUID(),
    });
  await api("byok/apimart", undefined, "DELETE");
  try {
    await expect(retry()).rejects.toThrow(/503.*MODEL_PROVIDER_UNAVAILABLE/);
  } finally {
    await configureProvider();
  }
  const { tasks } = await retry();
  expect(tasks[0].retryOfTaskId).toBe(id);
  expect(await terminal(tasks[0].id)).toMatchObject({ status: "succeeded", attemptCount: 1 });
  expect(submitted.size).toBe(count + 2);
});

it("serves reads and commits canvas saves during concurrent claims and deliveries", async () => {
  holdResults();
  const count = submitted.size;
  const ids = await Promise.all(Array.from({ length: 4 }, () => submit()));
  await vi.waitUntil(() => polls.size === 2, wait);
  await vi.waitUntil(async () => {
    const { tasks } = await statuses(ids);
    return (
      tasks.filter(
        (task) =>
          task.status === "running" && task.heartbeatAt && task.heartbeatAt !== task.startedAt,
      ).length === 2
    );
  }, wait);
  const route = `projects/${projectId}`;
  type Project = { id: string; canvasRevision: number; canvasData: { revision: number } };
  const project = await api<Project>(route);
  let revision = project.canvasRevision;
  for (let round = 0; round < 6; round++) {
    const requests = Promise.all([
      api<Project>(
        route,
        { canvasData: { revision: revision + 1 }, baseRevision: revision },
        "PATCH",
      ),
      api<Project>(route),
      statuses(ids),
    ]);
    if (round === 1) release();
    const [saved, read, batch] = await requests;
    expect(saved.canvasRevision).toBe(++revision);
    expect(read.id).toBe(projectId);
    expect(batch.tasks).toHaveLength(ids.length);
  }
  const tasks = await Promise.all(ids.map(terminal));
  for (const task of tasks) expect(task).toMatchObject({ status: "succeeded", attemptCount: 1 });
  expect(submitted.size).toBe(count + ids.length);
  expect(await api<Project>(route)).toMatchObject({
    canvasRevision: revision,
    canvasData: { revision },
  });
});

async function inFlight() {
  holdResults();
  const id = await submit();
  const requestId = await vi.waitUntil(async () => {
    const task = await status(id);
    return task.status === "running" && task.providerRequestId && polls.has(task.providerRequestId)
      ? task.providerRequestId
      : undefined;
  }, wait);
  return { id, requestId };
}

it("drains on pause and claims queued work after resume without resubmitting", async () => {
  const count = submitted.size;
  const { id, requestId } = await inFlight();
  child.send("pause");
  expect(await message()).toBe("pausing");
  const queued = await submit();
  const paused = message();
  release();
  expect(await paused).toBe("paused");
  expect(await status(id)).toMatchObject({ status: "succeeded", providerRequestId: requestId });
  expect((await status(queued)).status).toBe("queued");
  child.send("resume");
  expect(await message()).toBe("resumed");
  expect((await terminal(queued)).status).toBe("succeeded");
  expect(submitted.size).toBe(count + 2);
});

it("never resubmits after a crash before or after persisting the provider ID", async () => {
  const count = submitted.size;
  const { id, requestId } = await inFlight();
  holdSubmission = true;
  const pendingId = await submit();
  await vi.waitUntil(() => submitted.size === count + 2, wait);
  expect(await status(pendingId)).toMatchObject({ status: "running", providerRequestId: null });
  const exit = once(child, "exit", { signal: AbortSignal.timeout(5000) });
  child.kill("SIGKILL");
  await exit;
  release();
  await boot();
  expect(await terminal(id)).toMatchObject({
    status: "failed",
    errorCode: "GENERATION_DELIVERY_TIMEOUT",
    providerRequestId: requestId,
    attemptCount: 2,
  });
  expect(await terminal(pendingId)).toMatchObject({
    status: "failed",
    errorCode: "GENERATION_DELIVERY_TIMEOUT",
    providerRequestId: null,
    attemptCount: 2,
  });
  expect(submitted.size).toBe(count + 2);
}, 70000);
