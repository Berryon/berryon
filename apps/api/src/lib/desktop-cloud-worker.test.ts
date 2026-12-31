import { mkdtemp, rm } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";
import { eq } from "drizzle-orm";
import { expect, it, vi } from "vitest";
import { closeDatabase, db, initDatabase } from "../db";
import { runMigrations } from "../db/migrate";
import { aiImages, balanceLedger, desktopTaskRoutes, generationTasks, user } from "../db/schema";
import { getDefaultAIService } from "../middleware/services";
import { startWorker } from "../worker";
import { onDesktopBalanceSpent, setDesktopCloudSession } from "./desktop-cloud-session";
import { runDesktopCloudTask } from "./desktop-cloud-worker";
import { GenerationTaskRepository } from "./generation-task-repository";
import { cancelGenerationTasks, submitGenerationTask } from "./generation-task-service";
import { getGenerationTaskStatusUpdates } from "./generation-task-status-service";
import { ensureLocalStorageRoot, localReadBytes, localUpload } from "./local-storage";

it("replays a lost reply once with the same payer, then recovers from the stored id without another submit", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "desktop-cloud-"));
  vi.stubEnv("DB_DRIVER", "pglite");
  vi.stubEnv("DESKTOP_MODE", "true");
  vi.stubEnv("SELF_HOST_MODE", "true");
  vi.stubEnv("STORAGE_DRIVER", "fs");
  vi.stubEnv("S3_PUBLIC_URL", "http://127.0.0.1:43117/media");
  vi.stubEnv("PGLITE_DATA_DIR", path.join(dir, "pgdata"));
  vi.stubEnv("LOCAL_STORAGE_ROOT", path.join(dir, "media"));
  const submissions = new Map<string, string>();
  const attempts: string[] = [];
  const violations: string[] = [];
  let state = "running",
    uploads = 0,
    origin = "",
    error = "",
    expired = false,
    mediaDown = false,
    mediaRejected = false,
    holdUpload: (() => void) | null = null;
  const server = createServer(async (req, res) => {
    const chunks: Buffer[] = [];
    for await (const chunk of req) chunks.push(chunk);
    const text = Buffer.concat(chunks).toString();
    const url = req.url?.replace("/api/_cloud/desktop", "");
    if (url === "/out") {
      if (req.headers.authorization) violations.push("leaked authorization");
      if (expired) {
        res.writeHead(410);
        res.end();
        return;
      }
      res.writeHead(200, { "Content-Type": "image/png" });
      res.end("local-result");
      return;
    }
    if (
      req.headers.authorization !== "Bearer alice" ||
      req.headers["x-berryon-desktop-version"] !== "1"
    )
      violations.push("wrong session");
    const send = (data: unknown) => res.end(JSON.stringify({ success: true, data }));
    if (url === "/media/relay") {
      res.writeHead(404);
      res.end();
      return;
    }
    if (url === "/media") {
      if (holdUpload) {
        holdUpload();
        return;
      }
      if (mediaDown) {
        req.socket.destroy();
        return;
      }
      if (mediaRejected) {
        res.writeHead(401);
        res.end(JSON.stringify({ success: false, error: { code: "DESKTOP_TOKEN_INVALID" } }));
        return;
      }
      uploads++;
      send({ url: `${origin}/media/asset`, expiresAt: new Date(Date.now() + 60000).toISOString() });
      return;
    }
    if (url === "/tasks") {
      if (error === "DROP") {
        req.socket.destroy();
        return;
      }
      if (error) {
        const statuses: Record<string, number> = { PRICE_CHANGED: 409, INSUFFICIENT_BALANCE: 402 };
        res.writeHead(statuses[error] ?? 403);
        res.end(JSON.stringify({ success: false, error: { code: error } }));
        return;
      }
      const key = String(req.headers["idempotency-key"]);
      if (submissions.has(key) && submissions.get(key) !== text) violations.push("body changed");
      submissions.set(key, text);
      attempts.push(key);
      if (attempts.length === 1) {
        req.socket.destroy();
        return;
      }
      send({ task: { id: "remote" } });
      return;
    }
    if (url === "/tasks/remote/cancel") {
      state = "cancelled";
      send({});
      return;
    }
    if (url === "/tasks/status") {
      send({
        tasks: [
          {
            id: "remote",
            status: state,
            chargedMicroUsd: 12_500,
            results: [{ url: `${origin}/out`, width: 1, height: 1 }],
          },
        ],
      });
      return;
    }
    violations.push("unexpected route");
    res.writeHead(404);
    res.end();
  });
  try {
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const bound = server.address();
    if (!bound || typeof bound === "string") throw new Error("No loopback server");
    origin = `http://127.0.0.1:${bound.port}`;
    const realFetch = globalThis.fetch;
    vi.stubGlobal("fetch", async (input: Parameters<typeof fetch>[0], init?: RequestInit) => {
      if (new URL(input instanceof Request ? input.url : String(input)).origin !== origin) {
        violations.push("provider contacted");
        throw new Error("unexpected host");
      }
      return realFetch(input, init);
    });
    const login = (accountId: string) =>
      setDesktopCloudSession({
        accountId,
        token: accountId,
        aiSource: "cloud",
        appVersion: "1",
        apiOrigin: origin,
      });
    login("alice");
    await runMigrations();
    const userId = "local";
    await db
      .insert(user)
      .values({ id: userId, name: "Local", email: "local@example.test", balanceMicroUsd: 123 });
    await ensureLocalStorageRoot();
    const uploaded = await localUpload({
      key: "users/local/images/input.png",
      data: Buffer.from("test"),
      contentType: "image/png",
    });
    await db.insert(aiImages).values({
      userId,
      width: 1,
      height: 1,
      fileSize: 4,
      source: "ai",
      mediaType: "image",
      r2Key: uploaded.key,
      r2Url: uploaded.url,
      prompt: "test",
      model: "seedream-4.5",
      status: "completed",
    });
    const submit = () =>
      submitGenerationTask(
        {
          type: "image_generate",
          userId,
          projectId: null,
          aiService: getDefaultAIService(),
          request: {
            prompt: "product",
            model: "seedream-4.5",
            aspectRatio: "1:1",
            imageSize: "2K",
            numberOfImages: 1,
            referenceImages: [uploaded.url],
          },
        },
        { approvedMicroUsd: 12500 },
      );
    setDesktopCloudSession({
      apiOrigin: origin,
      accountId: null,
      token: null,
      appVersion: "1",
      aiSource: "cloud",
    });
    await expect(submit()).rejects.toMatchObject({ code: "CLOUD_SIGN_IN_REQUIRED" });
    login("alice");
    const task = await submit();
    const repo = new GenerationTaskRepository();
    let clock = Date.now() + 1000;
    async function run() {
      clock += 5000;
      const claim = await repo.claimNextQueuedTask({ now: new Date(clock), staleAfterMs: 1 });
      if (!claim) throw new Error("no claim");
      return runDesktopCloudTask(claim);
    }
    expect((await run()).status).toBe("retryable");
    expect(attempts).toEqual([`desktop:${task.id}:1`]);
    await closeDatabase();
    await initDatabase();
    setDesktopCloudSession(null);
    expect((await run()).status).toBe("retryable");
    login("bob");
    expect((await run()).status).toBe("retryable");
    expect(attempts).toHaveLength(1);
    login("alice");
    expect((await run()).status).toBe("retryable");
    expect(
      (await db.select().from(desktopTaskRoutes).where(eq(desktopTaskRoutes.taskId, task.id)))[0]
        .cloudTaskId,
    ).toBe("remote");
    await closeDatabase();
    await initDatabase();
    login("bob");
    expect((await run()).status).toBe("retryable");
    setDesktopCloudSession({
      apiOrigin: origin,
      accountId: "alice",
      token: "alice",
      appVersion: "1",
      aiSource: "byok",
    });
    state = "succeeded";
    expect((await run()).status).toBe("succeeded");
    expect(submissions.size).toBe(1);
    expect(attempts).toHaveLength(2);
    expect(uploads).toBe(1);
    expect(JSON.parse([...submissions.values()][0])).toMatchObject({
      approvedMicroUsd: 12500,
      request: { referenceImages: [`${origin}/media/asset`] },
    });
    const result = await repo.getTaskById(task.id);
    expect(result?.status).toBe("succeeded");
    expect(result?.chargedMicroUsd).toBe(12_500);
    const [output] = await db
      .select()
      .from(aiImages)
      .where(eq(aiImages.id, result!.results![0].mediaId));
    expect((await localReadBytes(output.r2Key!, 100)).toString()).toBe("local-result");
    login("alice");
    state = "running";
    const pending = await submit();
    expect((await run()).status).toBe("retryable");
    await cancelGenerationTasks({ userId, taskIds: [pending.id] });
    await run();
    expect((await repo.getTaskById(pending.id))?.status).toBe("cancelled");
    const beforeCancel = attempts.length;
    const cancelled = await submit();
    await cancelGenerationTasks({ userId, taskIds: [cancelled.id] });
    await run();
    expect(attempts).toHaveLength(beforeCancel);
    expect((await repo.getTaskById(cancelled.id))?.status).toBe("cancelled");
    state = "succeeded";
    expired = true;
    const paid = await submit();
    expect(await run()).toMatchObject({ status: "retryable" });
    await db
      .update(generationTasks)
      .set({ createdAt: new Date(Date.now() - 61 * 60_000) })
      .where(eq(generationTasks.id, paid.id));
    expect(await run()).toMatchObject({ status: "failed", errorCode: "CLOUD_OUTPUT_EXPIRED" });
    for (const code of ["PRICE_CHANGED", "INSUFFICIENT_BALANCE"]) {
      error = code;
      await submit();
      expect(await run()).toMatchObject({
        status: "failed",
        errorCode: code === "PRICE_CHANGED" ? code : "CLOUD_BALANCE_EMPTY",
      });
    }
    expired = false;
    const uploadsBefore = uploads;
    error = "DROP";
    await submit();
    expect((await run()).status).toBe("retryable");
    error = "GENERATION_INPUT_REUPLOAD_REQUIRED";
    expect((await run()).status).toBe("retryable");
    error = "";
    expect((await run()).status).toBe("succeeded");
    expect(uploads).toBe(uploadsBefore + 2);
    error = "GENERATION_INPUT_REUPLOAD_REQUIRED";
    await submit();
    expect(await run()).toMatchObject({ status: "failed", errorCode: error });
    error = "";
    const spent = vi.fn();
    const offSpent = onDesktopBalanceSpent(spent);
    mediaDown = true;
    const stuck = await submit();
    const percent = async (id: string) =>
      (await getGenerationTaskStatusUpdates({ userId, taskIds: [id] }))[0].inputUploadPercent;
    for (const retryAfterMs of [10_000, 30_000, 60_000]) {
      expect(await run()).toMatchObject({ status: "retryable", retryAfterMs });
      expect(await percent(stuck.id)).toBeTypeOf("number");
    }
    expect(await run()).toMatchObject({ status: "failed", errorCode: "CLOUD_UPLOAD_FAILED" });
    expect(await percent(stuck.id)).toBeNull();
    expect(spent).not.toHaveBeenCalled();
    mediaDown = false;
    mediaRejected = true;
    const signedOut = await submit();
    expect((await run()).status).toBe("retryable");
    expect(await percent(signedOut.id)).toBeNull();
    mediaRejected = false;
    expect((await run()).status).toBe("succeeded");
    expect(spent).toHaveBeenCalledOnce();
    spent.mockClear();
    const stopped = await submit();
    const uploading = new Promise<void>((resolve) => {
      holdUpload = resolve;
    });
    const stopping = run();
    await uploading;
    await cancelGenerationTasks({ userId, taskIds: [stopped.id] });
    await stopping;
    holdUpload = null;
    expect((await repo.getTaskById(stopped.id))?.status).toBe("cancelled");
    await submit();
    expect((await run()).status).toBe("succeeded");
    expect(spent).toHaveBeenCalledOnce();
    offSpent();
    const live = await submit();
    const controller = new AbortController();
    const worker = startWorker(
      {
        DB_DRIVER: "pglite",
        NODE_ENV: "test",
        GENERATION_WORKER_CONCURRENCY: "1",
        GENERATION_WORKER_POLL_INTERVAL_MS: "20",
      },
      {
        signal: controller.signal,
        shutdownSignal: controller.signal,
        closeDbOnExit: false,
        registerSignalHandlers: false,
      },
    );
    try {
      await vi.waitUntil(async () => (await repo.getTaskById(live.id))?.status === "succeeded", {
        timeout: 20000,
      });
    } finally {
      controller.abort();
      await worker;
    }
    expect((await db.select().from(user))[0].balanceMicroUsd).toBe(123);
    expect(await db.select().from(balanceLedger)).toHaveLength(0);
    expect(violations).toEqual([]);
  } finally {
    setDesktopCloudSession(null);
    server.closeAllConnections();
    server.close();
    await closeDatabase();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    await rm(dir, { recursive: true, force: true });
  }
}, 60000);
