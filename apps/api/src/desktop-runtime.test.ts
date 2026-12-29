import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  type DesktopRuntimeHandle,
  setDesktopCloudSession,
  startDesktopRuntime,
} from "./desktop-runtime";
import { DESKTOP_TOKEN_HEADER } from "./lib/desktop-security";

describe("desktop-runtime", () => {
  const handles: DesktopRuntimeHandle[] = [];
  const tempDirs: string[] = [];
  const originalDbDriver = process.env.DB_DRIVER;

  afterEach(async () => {
    for (const handle of handles.splice(0)) {
      await handle.shutdown();
    }
    for (const dir of tempDirs.splice(0)) {
      rmSync(dir, { recursive: true, force: true });
    }
    if (originalDbDriver === undefined) {
      delete process.env.DB_DRIVER;
    } else {
      process.env.DB_DRIVER = originalDbDriver;
    }
  });

  it("boots PGlite + local FS + SPA + local auto-login end-to-end with desktop token enforcement", async () => {
    const rootDir = mkdtempSync(path.join(tmpdir(), "berryon-desktop-rt-"));
    tempDirs.push(rootDir);
    const webDir = path.join(rootDir, "web");
    mkdirSync(webDir, { recursive: true });
    writeFileSync(path.join(webDir, "index.html"), "<!doctype html><div id='root'>desktop</div>");

    mkdirSync(path.join(webDir, "examples"));
    writeFileSync(path.join(webDir, "examples", "crayon.svg"), "<svg>web</svg>");
    const examplesDir = path.join(rootDir, "examples");
    mkdirSync(examplesDir);
    writeFileSync(path.join(examplesDir, "index.html"), "<h1>samples</h1>");

    const token = "desktop-test-token-1234567890";
    const handle = await startDesktopRuntime({
      dataDir: path.join(rootDir, "data"),
      preferredPort: 0,
      betterAuthSecret: "desktop-test-auth-secret-at-least-32-chars",
      byokEncryptionKey: "desktop-test-byok-secret-at-least-32-chars",
      desktopAuthToken: token,
      webDistDir: webDir,
      examplesDir,
      enableWorker: false,
    });
    handles.push(handle);

    const unauth = await fetch(`${handle.origin}/__health`);
    expect(unauth.status).toBe(403);

    setDesktopCloudSession({
      aiSource: "cloud",
      token: "secret",
      apiOrigin: "https://cloud.test",
      accountId: "a",
      appVersion: "1",
    });
    const aiStatus = await fetch(`${handle.origin}/api/desktop/ai-status`, {
      headers: { [DESKTOP_TOKEN_HEADER]: token },
    });
    expect(await aiStatus.json()).toEqual({
      aiSource: "cloud",
      billingEnabled: true,
      cloudReady: true,
    });
    setDesktopCloudSession(null);
    const health = await fetch(`${handle.origin}/__health`, {
      headers: { [DESKTOP_TOKEN_HEADER]: token },
    });
    expect(health.status).toBe(200);
    expect(await health.json()).toEqual({ status: "ok" });

    const ready = await fetch(`${handle.origin}/__ready`, {
      headers: { [DESKTOP_TOKEN_HEADER]: token },
    });
    expect(ready.status).toBe(200);

    const html = await fetch(`${handle.origin}/`, {
      headers: { [DESKTOP_TOKEN_HEADER]: token },
    });
    expect(html.status).toBe(200);
    expect(await html.text()).toContain("desktop");

    for (const [route, body] of [
      ["/examples/", "<h1>samples</h1>"],
      ["/examples/crayon.svg", "<svg>web</svg>"],
    ]) {
      const res = await fetch(`${handle.origin}${route}`, {
        headers: { [DESKTOP_TOKEN_HEADER]: token },
      });
      expect(res.status).toBe(200);
      expect(await res.text()).toBe(body);
    }

    const login = await fetch(`${handle.origin}/api/auth/sign-in/local-workspace`, {
      method: "POST",
      headers: {
        Origin: handle.origin,
        "Content-Type": "application/json",
        [DESKTOP_TOKEN_HEADER]: token,
      },
      body: "{}",
    });
    expect(login.status).toBe(200);
    const loginJson = (await login.json()) as { user?: { email?: string } };
    expect(loginJson.user?.email).toBe("local@berryon.localhost");

    const cookieHeader = login.headers.get("set-cookie")?.split(";")[0] ?? "";
    expect(cookieHeader).toBeTruthy();

    const createRes = await fetch(`${handle.origin}/api/projects`, {
      method: "POST",
      headers: {
        Origin: handle.origin,
        Cookie: cookieHeader,
        "Content-Type": "application/json",
        [DESKTOP_TOKEN_HEADER]: token,
      },
      body: JSON.stringify({ name: "Desktop Local Project" }),
    });
    expect(createRes.status).toBe(201);
    const created = (await createRes.json()) as { success: boolean; data: { id: string } };
    expect(created.success).toBe(true);

    const tinyPng = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+X2dIAAAAASUVORK5CYII=",
      "base64",
    );
    const presignRes = await fetch(`${handle.origin}/api/ai-images/presign`, {
      method: "POST",
      headers: {
        Origin: handle.origin,
        Cookie: cookieHeader,
        "Content-Type": "application/json",
        [DESKTOP_TOKEN_HEADER]: token,
      },
      body: JSON.stringify({
        projectId: created.data.id,
        filename: "pixel.png",
        contentType: "image/png",
        fileSize: tinyPng.byteLength,
      }),
    });
    expect(presignRes.status).toBe(200);
    const presignJson = (await presignRes.json()) as {
      success: boolean;
      data: { uploadUrl: string; key: string; cdnUrl: string };
    };
    expect(presignJson.success).toBe(true);

    const putRes = await fetch(presignJson.data.uploadUrl, {
      method: "PUT",
      headers: {
        "Content-Type": "image/png",
        [DESKTOP_TOKEN_HEADER]: token,
      },
      body: tinyPng,
    });
    expect(putRes.status).toBe(200);

    const confirmRes = await fetch(`${handle.origin}/api/ai-images/presign/confirm`, {
      method: "POST",
      headers: {
        Origin: handle.origin,
        Cookie: cookieHeader,
        "Content-Type": "application/json",
        [DESKTOP_TOKEN_HEADER]: token,
      },
      body: JSON.stringify({
        projectId: created.data.id,
        key: presignJson.data.key,
        purpose: "canvas",
        filename: "pixel.png",
        contentType: "image/png",
        fileSize: tinyPng.byteLength,
      }),
    });
    if (confirmRes.status !== 201) {
      throw new Error(`confirm failed (${confirmRes.status}): ${await confirmRes.text()}`);
    }
    expect(confirmRes.status).toBe(201);

    const fetched = await fetch(presignJson.data.cdnUrl, {
      headers: { [DESKTOP_TOKEN_HEADER]: token },
    });
    expect(fetched.status).toBe(200);
    expect(Buffer.from(await fetched.arrayBuffer()).equals(tinyPng)).toBe(true);

    const projectId = created.data.id;
    const firstOrigin = handle.origin;
    const firstPort = handle.port;
    const sseController = new AbortController();
    const ssePromise = fetch(`${firstOrigin}/api/projects/${projectId}/events`, {
      headers: {
        Origin: firstOrigin,
        Cookie: cookieHeader,
        [DESKTOP_TOKEN_HEADER]: token,
      },
      signal: sseController.signal,
    }).catch(() => null);

    await new Promise((resolve) => setTimeout(resolve, 150));
    const shutdownStart = Date.now();
    await handle.shutdown();
    handles.pop();
    sseController.abort();
    await ssePromise;
    expect(Date.now() - shutdownStart).toBeLessThan(3500);

    const restarted = await startDesktopRuntime({
      dataDir: path.join(rootDir, "data"),
      preferredPort: 0,
      betterAuthSecret: "desktop-test-auth-secret-at-least-32-chars",
      byokEncryptionKey: "desktop-test-byok-secret-at-least-32-chars",
      desktopAuthToken: token,
      webDistDir: webDir,
      enableWorker: false,
      allowLocalByokUrls: false,
    });
    handles.push(restarted);
    expect(restarted.port).not.toBe(firstPort);

    const login2 = await fetch(`${restarted.origin}/api/auth/sign-in/local-workspace`, {
      method: "POST",
      headers: {
        Origin: restarted.origin,
        "Content-Type": "application/json",
        [DESKTOP_TOKEN_HEADER]: token,
      },
      body: "{}",
    });
    expect(login2.status).toBe(200);
    const cookie2 = login2.headers.get("set-cookie")?.split(";")[0] ?? "";

    const projRes = await fetch(`${restarted.origin}/api/projects/${projectId}`, {
      headers: {
        Origin: restarted.origin,
        Cookie: cookie2,
        [DESKTOP_TOKEN_HEADER]: token,
      },
    });
    expect(projRes.status).toBe(200);
    const projJson = (await projRes.json()) as {
      data?: { images?: Array<{ r2Url?: string }> };
    };
    const imageUrl = projJson.data?.images?.[0]?.r2Url ?? "";
    expect(imageUrl.startsWith(restarted.origin)).toBe(true);
    const reFetched = await fetch(imageUrl, {
      headers: { [DESKTOP_TOKEN_HEADER]: token },
    });
    expect(reFetched.status).toBe(200);
    expect(Buffer.from(await reFetched.arrayBuffer()).equals(tinyPng)).toBe(true);
  }, 30_000);

  it("closes without waiting for an agent recovery turn", async () => {
    const dataDir = mkdtempSync(path.join(tmpdir(), "berryon-quit-"));
    tempDirs.push(dataDir);
    const recovery = await import("./routes/agent/question-continuation");
    const worker = await import("./worker");
    const turn = vi
      .spyOn(recovery, "recoverAgentQuestions")
      .mockImplementation(() => new Promise(() => {}));
    vi.spyOn(worker, "startWorker").mockImplementation(
      (_env, { signal } = {}) =>
        new Promise<void>((resolve) => signal?.addEventListener("abort", () => resolve())),
    );
    try {
      const handle = await startDesktopRuntime({
        dataDir,
        preferredPort: 0,
        betterAuthSecret: "desktop-test-auth-secret-at-least-32-chars",
        byokEncryptionKey: "desktop-test-byok-secret-at-least-32-chars",
        desktopAuthToken: "desktop-test-token-1234567890",
        enableWorker: true,
      });
      expect(turn).toHaveBeenCalledOnce();
      await handle.shutdown();
    } finally {
      vi.restoreAllMocks();
    }
  }, 10000);

  it("rejects startup when desktopAuthToken is missing or too short", async () => {
    const rootDir = mkdtempSync(path.join(tmpdir(), "berryon-desktop-tok-"));
    tempDirs.push(rootDir);
    await expect(
      startDesktopRuntime({
        dataDir: path.join(rootDir, "data"),
        preferredPort: 0,
        betterAuthSecret: "desktop-test-auth-secret-at-least-32-chars",
        byokEncryptionKey: "desktop-test-byok-secret-at-least-32-chars",
        desktopAuthToken: "short",
        enableWorker: false,
      }),
    ).rejects.toThrow(/desktopAuthToken/);
  });
});
