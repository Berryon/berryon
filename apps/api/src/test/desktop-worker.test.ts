import { type ChildProcess, fork } from "node:child_process";
import { once } from "node:events";
import { mkdir, mkdtemp, readFile, rename, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  ANGLE_MODEL_ID,
  angleOutputSize,
  createNodeFlowDocument,
  type FlowRunList,
  flowPlanDigest,
  flowRunCaps,
  type GenerationTaskStatusUpdate,
  type GenerationTaskSummary,
  isFlowAudio,
  planNodeFlowGroupExecution,
  VIDEO_UPSCALE_MODEL,
  type VideoToolInput,
} from "@repo/shared";
import { build } from "esbuild";
import sharp from "sharp";
import { afterAll, afterEach, beforeAll, expect, it, vi } from "vitest";
import manifest from "../../package.json" with { type: "json" };

const BUSY_MACHINE_MS = 20000;
const token = "desktop-worker-test-token";
const apiKey = "fake-apimart-key";
let root: string;
let bundle: string;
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
const outcomes = new Map<
  string,
  "failed" | "expired" | "offline" | "busy" | "limited" | "large" | "download"
>();
const downloads = new Map<string, number>();
let musicSubmissions = 0;
let musicPolls = 0;
let uploads = 0;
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
  if (url.pathname === "/v1/music/generations") {
    req.resume();
    musicSubmissions++;
    return send([{ task_id: "paid-track", status: "submitted" }]);
  }
  if (url.pathname === "/v1/music/tasks/paid-track") {
    if (++musicPolls === 1) return res.writeHead(503).end();
    return send({
      id: "paid-track",
      status: "completed",
      result: { music: [{ audio_url: "https://audio.example.org/track.mp3", duration: 30 }] },
    });
  }
  if (url.pathname === "/audio")
    return res.writeHead(200, { "content-type": "audio/mpeg" }).end("audio");
  if (url.pathname.startsWith("/fal/")) {
    req.resume();
    const json = (body: unknown) => {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify(body));
    };
    if (url.pathname === "/fal/storage/upload/initiate")
      return json({
        upload_url: `${baseUrl}/fal/upload`,
        file_url: "https://files.example.org/input",
      });
    if (req.method === "PUT" && url.pathname === "/fal/upload") {
      uploads++;
      return json({});
    }
    if (
      req.method === "POST" &&
      [ANGLE_MODEL_ID, VIDEO_UPSCALE_MODEL].some((endpoint) => url.pathname === `/fal/${endpoint}`)
    ) {
      const id = crypto.randomUUID();
      submitted.set(id, url.pathname.endsWith(ANGLE_MODEL_ID) ? "image" : "video");
      return json({ request_id: id, status: "IN_QUEUE" });
    }
    const id = url.pathname.split("/requests/")[1]?.split("/")[0];
    if (!submitted.has(id)) return res.writeHead(404).end();
    if (url.pathname.endsWith("/status")) {
      polls.add(id);
      await gate;
      if (res.destroyed) return;
      return json({ request_id: id, status: "COMPLETED" });
    }
    const file = { url: `${baseUrl}/output/${id}` };
    return json(submitted.get(id) === "image" ? { images: [file, file] } : { video: file });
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
    if (res.destroyed) return;
    if (outcomes.get(id) === "offline") return res.destroy();
    if (outcomes.get(id) === "limited") return res.writeHead(429, { "Retry-After": "420" }).end();
    if (outcomes.get(id) === "busy") return res.writeHead(503).end();
    if (outcomes.get(id) === "expired") {
      res.writeHead(404).end();
      return;
    }
    if (failNext || outcomes.get(id) === "failed") {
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
    downloads.set(id, (downloads.get(id) ?? 0) + 1);
    if (outcomes.get(id) === "download") return res.writeHead(503).end();
    res
      .writeHead(200, { "Content-Type": kind === "image" ? "image/png" : "video/mp4" })
      .end(
        outcomes.get(id) === "large"
          ? Buffer.concat([media.video, Buffer.alloc(4194304)])
          : media[kind],
      );
    return;
  }
  res.writeHead(404).end();
});

function message(timeout = BUSY_MACHINE_MS) {
  return once(child, "message", { signal: AbortSignal.timeout(timeout) }).then(([value]) => value);
}

const sourcesForTestSelection = () => import("./desktop-worker");
void sourcesForTestSelection;

async function bundleWorkerForFastRestarts() {
  const parent = path.resolve(import.meta.dirname, "../../.turbo");
  await mkdir(parent, { recursive: true });
  bundle = await mkdtemp(path.join(parent, "desktop-worker-"));
  await build({
    entryPoints: [path.join(import.meta.dirname, "desktop-worker.ts")],
    outdir: bundle,
    outExtension: { ".js": ".mjs" },
    bundle: true,
    splitting: true,
    sourcemap: true,
    platform: "node",
    format: "esm",
    target: "node24",
    external: Object.keys(manifest.dependencies).filter((name) => !name.startsWith("@repo/")),
    logLevel: "error",
  });
}

async function boot(flowRuns = false) {
  child = fork(path.join(bundle, "desktop-worker.mjs"), [root, token, baseUrl], {
    execArgv: ["--enable-source-maps"],
    silent: true,
    env: {
      PATH: process.env.PATH,
      NODE_COMPILE_CACHE: path.join(bundle, "cache"),
      FLOW_SERVER_RUNS: flowRuns ? "true" : "false",
      GENERATION_WORKER_POLL_INTERVAL_MS: "50",
      GENERATION_TASK_HEARTBEAT_INTERVAL_MS: "250",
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
    signal: AbortSignal.timeout(BUSY_MACHINE_MS),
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
  await bundleWorkerForFastRestarts();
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
      const exit = once(child, "exit", { signal: AbortSignal.timeout(BUSY_MACHINE_MS) });
      child.send("shutdown");
      expect((await exit)[0]).toBe(0);
    }
  } finally {
    child?.kill("SIGKILL");
    for (const dir of [root, bundle]) if (dir) await rm(dir, { recursive: true, force: true });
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

const wait = { timeout: BUSY_MACHINE_MS, interval: 50 };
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
            scope === "project" ? { projectId: task.projectId } : { userId: task.userId },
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
    await expect(retry()).rejects.toThrow(/422.*AI_SOURCE_REQUIRED/);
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

async function inFlight(kind: Kind = "image") {
  const id = await submit(kind);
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
  holdResults();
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

async function restart(graceful: boolean, requestIds: string[]) {
  const exit = once(child, "exit", { signal: AbortSignal.timeout(BUSY_MACHINE_MS) });
  if (graceful) child.send("shutdown");
  else child.kill("SIGKILL");
  expect(await exit).toEqual(graceful ? [0, null] : [null, "SIGKILL"]);
  polls.clear();
  release();
  await boot();
  await vi.waitUntil(() => requestIds.every((id) => polls.has(id)), {
    timeout: 4000,
    interval: 50,
  });
}

it.each(["quit", "kill"])(
  "recovers an image and video after %s with one submission each",
  async (mode) => {
    const count = submitted.size;
    holdResults();
    const pair = await Promise.all([inFlight("image"), inFlight("video")]);
    await restart(
      mode === "quit",
      pair.map((t) => t.requestId),
    );
    for (const { id, requestId } of pair) {
      const task = await terminal(id);
      const kind = submitted.get(requestId)!;
      expect(task).toMatchObject({
        status: "succeeded",
        providerRequestId: requestId,
        attemptCount: 2,
        results: [{ mediaType: kind }],
      });
      const url = new URL(task.results![0].url);
      expect(await readFile(path.join(root, decodeURIComponent(url.pathname)))).toEqual(
        media[kind],
      );
    }
    expect(submitted.size).toBe(count + 2);
  },
  70000,
);

it("ends failed and expired provider requests on restart without resubmission", async () => {
  const count = submitted.size;
  holdResults();
  const [failed, expired] = await Promise.all([inFlight(), inFlight("video")]);
  outcomes.set(failed.requestId, "failed");
  outcomes.set(expired.requestId, "expired");
  await restart(false, [failed.requestId, expired.requestId]);
  expect(await terminal(failed.id)).toMatchObject({
    status: "failed",
    errorCode: "PROVIDER_INVALID_REQUEST",
    providerRequestId: failed.requestId,
    attemptCount: 2,
  });
  expect(await terminal(expired.id)).toMatchObject({
    status: "failed",
    errorCode: "PROVIDER_REQUEST_EXPIRED",
    providerRequestId: expired.requestId,
    attemptCount: 2,
  });
  expect(submitted.size).toBe(count + 2);
}, 70000);

it("never resubmits after a crash before ID persistence", async () => {
  const count = submitted.size;
  holdResults();
  holdSubmission = true;
  const pendingId = await submit();
  await vi.waitUntil(() => submitted.size === count + 1, wait);
  expect(await status(pendingId)).toMatchObject({ status: "running", providerRequestId: null });
  await restart(false, []);
  expect(await terminal(pendingId)).toMatchObject({
    status: "failed",
    errorCode: "GENERATION_DELIVERY_TIMEOUT",
    providerRequestId: null,
    attemptCount: 2,
  });
  expect(polls.size).toBe(0);
  expect(submitted.size).toBe(count + 1);
}, 70000);

async function command(value: string) {
  const reply = message();
  child.send(value);
  return reply;
}

async function waiting(id: string, attemptCount: number, errorCode = "PROVIDER_RECOVERY_RETRY") {
  await vi.waitFor(
    async () => {
      expect(await status(id)).toMatchObject({ status: "queued", attemptCount, errorCode });
    },
    { timeout: 25000, interval: 100 },
  );
}

it("resumes with a video still polling and keeps the two-task limit", async () => {
  const count = submitted.size;
  holdResults();
  const video = await inFlight("video");
  expect(await command("pause")).toBe("pausing");
  const queued = await submit();
  const third = await submit();
  expect(await command("resume")).toBe("resumed");
  await vi.waitUntil(() => polls.size === 2, wait);
  expect(await status(video.id)).toMatchObject({ status: "running", attemptCount: 1 });
  expect((await status(queued)).status).toBe("running");
  expect((await status(third)).status).toBe("queued");
  const drained = message();
  release();
  expect(await drained).toBe("paused");
  for (const id of [video.id, queued, third])
    expect(await terminal(id)).toMatchObject({ status: "succeeded", attemptCount: 1 });
  expect(submitted.size).toBe(count + 3);
});

it("recovers both first polls after sleeping through the image and video deadlines", async () => {
  const count = submitted.size;
  holdResults();
  const pair = await Promise.all([inFlight(), inFlight("video")]);
  expect(await command("asleep")).toBe("asleep");
  try {
    release();
    await Promise.all(pair.map(({ id }) => waiting(id, 1)));
  } finally {
    expect(await command("awake")).toBe("awake");
  }
  for (const { id, requestId } of pair) {
    expect(await command(`due:${id}`)).toBe(30000);
    expect(await terminal(id)).toMatchObject({
      status: "succeeded",
      attemptCount: 2,
      providerRequestId: requestId,
    });
  }
  expect(submitted.size).toBe(count + 2);
}, 40000);

it("retries offline recovery beyond three attempts, frees both slots and allows cancellation", async () => {
  const count = submitted.size;
  holdResults();
  const [retry, cancel] = await Promise.all([inFlight(), inFlight("video")]);
  outcomes.set(retry.requestId, "offline");
  outcomes.set(cancel.requestId, "busy");
  await restart(true, [retry.requestId, cancel.requestId]);
  await Promise.all([waiting(retry.id, 2), waiting(cancel.id, 2)]);
  const fresh = await submit();
  expect((await terminal(fresh)).status).toBe("succeeded");
  await api("generation-tasks/cancel", { taskIds: [cancel.id] });
  expect((await status(cancel.id)).status).toBe("cancelled");
  outcomes.set(retry.requestId, "download");
  expect(await command(`due:${retry.id}`)).toBe(120000);
  await waiting(retry.id, 3);
  outcomes.set(retry.requestId, "limited");
  expect(await command(`due:${retry.id}`)).toBe(300000);
  await waiting(retry.id, 4);
  outcomes.delete(retry.requestId);
  expect(await command(`due:${retry.id}`)).toBe(420000);
  expect(await terminal(retry.id)).toMatchObject({
    status: "succeeded",
    providerRequestId: retry.requestId,
    attemptCount: 5,
  });
  expect(downloads.get(retry.requestId)).toBe(2);
  expect(submitted.size).toBe(count + 3);
}, 80000);

it("downloads an oversized video again after local storage becomes writable", async () => {
  const count = submitted.size;
  holdResults();
  const { id, requestId } = await inFlight("video");
  outcomes.set(requestId, "large");
  const dir = path.join(root, "media");
  await rename(dir, `${dir}-saved`);
  try {
    await writeFile(dir, "blocked");
    release();
    await waiting(id, 1, "GENERATION_DELIVERY_RETRY");
  } finally {
    await rm(dir, { force: true });
    await rename(`${dir}-saved`, dir);
  }
  expect(await command(`due:${id}`)).toBe(30000);
  const task = await terminal(id);
  expect(task).toMatchObject({
    status: "succeeded",
    providerRequestId: requestId,
    attemptCount: 2,
  });
  expect(downloads.get(requestId)).toBe(2);
  expect((await readFile(path.join(root, new URL(task.results![0].url).pathname))).length).toBe(
    4194304 + media.video.length,
  );
  expect(submitted.size).toBe(count + 1);
}, 40000);

it("fails before polling if the personal key was removed", async () => {
  const count = submitted.size;
  holdResults();
  const { id, requestId } = await inFlight();
  await api("byok/apimart", undefined, "DELETE");
  await restart(false, []);
  expect(await terminal(id)).toMatchObject({
    status: "failed",
    errorCode: "BYOK_CREDENTIALS_UNAVAILABLE",
    providerRequestId: requestId,
    attemptCount: 2,
  });
  expect(polls.size).toBe(0);
  expect(submitted.size).toBe(count + 1);
}, 70000);

it("resumes angle, verified video upscale and a client-polled clip without another upload or submission", async () => {
  await configureProvider();
  const [image, video] = await Promise.all([
    submit().then(terminal),
    submit("video").then(terminal),
  ]);
  const { choices } = await api<{ choices: { input: VideoToolInput }[] }>(
    "ai-images/edit-video/quote",
    { projectId, videoUrl: video.results![0].url, tool: "upscale" },
  );
  await api("byok", { falApiKey: "fake-fal-key" }, "PUT");
  const clip = {
    model: "music",
    text: "Warm piano",
    instrumental: true,
    durationSeconds: 30,
    approvedMicroUsd: 0,
    requestKey: crypto.randomUUID(),
  };
  expect(await api("tts/generate", clip)).toEqual({ pending: true });
  const count = submitted.size;
  const before = uploads;
  holdResults();
  const pair = await Promise.all([
    api<{ task: GenerationTaskSummary }>("ai-images/angle", {
      projectId,
      imageData: image.results![0].url,
      horizontal: -45,
      vertical: 30,
      zoom: 5,
    }),
    api<{ task: GenerationTaskSummary }>("ai-images/edit-video", choices[0].input),
  ]);
  const ids = await Promise.all(
    pair.map(({ task }) =>
      vi.waitUntil(async () => {
        const current = await status(task.id);
        if (current.status === "failed") throw new Error(JSON.stringify(current));
        return current.providerRequestId && polls.has(current.providerRequestId)
          ? current.providerRequestId
          : undefined;
      }, wait),
    ),
  );
  expect(uploads - before).toBe(2);
  await restart(true, ids);
  await expect(api("tts/generate", clip)).rejects.toThrow(/AUDIO_POLL_FAILED/);
  const track = await api<{ url: string }>("tts/generate", clip);
  expect(new URL(track.url).origin).toBe(origin);
  expect(musicSubmissions).toBe(1);
  for (const [index, { task }] of pair.entries()) {
    const result = await terminal(task.id);
    const kind = index === 0 ? "image" : "video";
    expect(result).toMatchObject({
      status: "succeeded",
      providerRequestId: ids[index],
      attemptCount: 2,
      results: [
        {
          mediaType: kind,
          ...(index === 0 ? angleOutputSize({ width: 64, height: 36 }) : { width: 64, height: 36 }),
        },
      ],
    });
    expect(new URL(result.results![0].url).origin).toBe(origin);
    expect(downloads.get(ids[index])).toBe(1);
  }
  expect(uploads - before).toBe(2);
  expect(submitted.size - count).toBe(2);
}, 70000);

it("approves, lists, stops and shares a flow across a desktop restart", async () => {
  await configureProvider();
  const doc = createNodeFlowDocument();
  for (const id of ["a", "b"])
    doc.nodes.push({
      id,
      type: "image",
      title: id,
      position: { x: 0, y: 0 },
      draft: {
        prompt: "a garden",
        count: 1,
        image: { model: "seedream-4.5", aspectRatio: "1:1", imageSize: "2K" },
      },
      media: null,
      origin: null,
    });
  doc.edges = [{ id: "ab", source: "a", target: "b" }];
  doc.groups = [{ id: "g", title: "test", color: "blue", nodeIds: ["a", "b"] }];
  const { id: projectId } = await api<{ id: string }>("projects", {
    name: "Desktop flow",
    canvasData: doc,
  });
  const plan = planNodeFlowGroupExecution(doc, "g", { billingEnabled: false })!;
  const list = () => api<FlowRunList>(`flow-runs/${projectId}`);
  const approval = {
    projectId,
    groupId: "g",
    approvalId: crypto.randomUUID(),
    revision: doc.revision,
    seen: 0,
    total: plan.totalMicroUsd,
    digest: await flowPlanDigest(plan),
    caps: flowRunCaps(plan),
  };
  const share = await api<{ token: string }>("project-review/flow/link", {
    projectId,
    action: "enable",
  });
  const view = () => api("project-review/flow/view", { projectId, token: share.token });
  expect(await view()).toMatchObject({
    name: "Desktop flow",
    nodes: [{ title: "a" }, { title: "b" }],
  });
  expect(await list()).toMatchObject({ enabled: false, runs: [] });
  await expect(api("flow-runs", approval)).rejects.toThrow(/FLOW_DISABLED/);
  const quit = once(child, "exit", { signal: AbortSignal.timeout(BUSY_MACHINE_MS) });
  child.send("shutdown");
  expect(await quit).toEqual([0, null]);
  await boot(true);
  expect(await command("pause-idle")).toBe("paused");
  const { id } = await api<{ id: string }>("flow-runs", approval);
  expect(await list()).toMatchObject({ enabled: true, runs: [{ id, status: "active" }] });
  const admitted = await command("advance-flow");
  expect((await status(admitted)).status).toBe("queued");
  const project = await request(`/api/projects/${projectId}/events`);
  const user = await request("/api/generation-tasks/events");
  await api(`flow-runs/${projectId}/${id}/stop`, {});
  expect((await list()).runs[0].status).toBe("stopping");
  expect(await command("advance-flow")).toBe(true);
  const cancelled = await status(admitted);
  expect(cancelled.status).toBe("cancelled");
  await Promise.all([
    expectEvent(project, cancelled, "project"),
    expectEvent(user, cancelled, "user"),
  ]);
  expect(await command("resume")).toBe("resumed");
  expect(await view()).toMatchObject({ name: "Desktop flow" });
  await vi.waitFor(
    async () => expect((await list()).runs[0]).toMatchObject({ id, status: "stopped" }),
    wait,
  );
  expect(await command("pause-idle")).toBe("paused");
  const { canvasData } = await api<{ canvasData: typeof doc }>(`projects/${projectId}`);
  const next = planNodeFlowGroupExecution(canvasData, "g", { billingEnabled: false })!;
  const { id: second } = await api<{ id: string }>("flow-runs", {
    ...approval,
    revision: canvasData.revision,
    digest: await flowPlanDigest(next),
    total: next.totalMicroUsd,
    caps: flowRunCaps(next),
    approvalId: crypto.randomUUID(),
    seen: (await list()).runs[0].sequence,
  });
  const count = submitted.size;
  const exit = once(child, "exit", { signal: AbortSignal.timeout(BUSY_MACHINE_MS) });
  child.send("interrupt-flow");
  expect(await exit).toEqual([42, null]);
  await boot(true);
  await vi.waitFor(
    async () =>
      expect((await list()).runs[0]).toMatchObject({
        id: second,
        status: "completed",
        steps: [
          { phase: "succeeded", attached: true },
          { phase: "succeeded", attached: true },
        ],
      }),
    { timeout: 18000, interval: 150 },
  );
  expect(submitted.size - count).toBe(2);
  expect(await view()).toMatchObject({
    nodes: [{ media: expect.any(String) }, { media: expect.any(String) }],
  });
  for (const { receipt } of (await list()).runs[0].steps) {
    if (!receipt || isFlowAudio(receipt)) throw new Error("Expected a finished take");
    expect(new URL(receipt.results[0].url).origin).toBe(origin);
  }
}, 70000);
