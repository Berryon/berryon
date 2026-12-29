import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { Hono } from "hono";
import { afterEach, describe, expect, it } from "vitest";
import {
  createSignedLocalUploadUrl,
  localHead,
  localReadBytes,
  localUpload,
} from "../lib/local-storage";
import { createLocalMediaRoute, createLocalUploadRoute } from "./local-storage";

describe("local-storage routes", () => {
  const dirs: string[] = [];

  function makeEnv(): NodeJS.ProcessEnv {
    const dir = mkdtempSync(path.join(tmpdir(), "berryon-media-route-"));
    dirs.push(dir);
    return {
      STORAGE_DRIVER: "fs",
      LOCAL_STORAGE_ROOT: dir,
      BETTER_AUTH_SECRET: "test-secret-with-at-least-32-characters-1234",
      S3_PUBLIC_URL: "http://127.0.0.1:43117/media",
      S3_FORCE_PATH_STYLE: "false",
      BETTER_AUTH_URL: "http://127.0.0.1:43117",
    };
  }

  afterEach(() => {
    for (const dir of dirs.splice(0)) {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("accepts signed PUT uploads and rejects tampered signatures", async () => {
    const env = makeEnv();
    const app = new Hono().route("/api/local-storage", createLocalUploadRoute(env));

    const payload = Buffer.from("binary-image-content");
    const signed = createSignedLocalUploadUrl(
      "generation-staging/uploads/test.png",
      "image/png",
      60,
      payload.byteLength,
      env,
    );

    const putRes = await app.request(signed.uploadUrl, {
      method: "PUT",
      headers: { "Content-Type": "image/png" },
      body: payload,
    });
    expect(putRes.status).toBe(200);

    const stored = await localReadBytes(
      "generation-staging/uploads/test.png",
      1024,
      undefined,
      env,
    );
    expect(stored.equals(payload)).toBe(true);

    const head = await localHead("generation-staging/uploads/test.png", env);
    expect(head?.contentType).toBe("image/png");
    expect(head?.etag).toBeTruthy();

    const badRes = await app.request(`${signed.uploadUrl}tampered`, {
      method: "PUT",
      body: payload,
    });
    expect(badRes.status).toBe(403);
  });

  it("serves public media with Range 206, 416, ETag 304, SVG sandbox CSP, and blocks private prefixes", async () => {
    const env = makeEnv();
    const app = new Hono().route("/media", createLocalMediaRoute(env));

    await localUpload(
      {
        key: "projects/p1/videos/clip.mp4",
        data: Buffer.from("0123456789"),
        contentType: "video/mp4",
      },
      env,
    );
    await localUpload(
      {
        key: "projects/p1/images/icon.svg",
        data: Buffer.from("<svg></svg>"),
        contentType: "image/svg+xml",
      },
      env,
    );
    await localUpload(
      { key: "agent-logs/private.json", data: Buffer.from("{}"), contentType: "application/json" },
      env,
    );

    const full = await app.request("http://127.0.0.1:43117/media/projects/p1/videos/clip.mp4");
    expect(full.status).toBe(200);
    expect(await full.text()).toBe("0123456789");
    expect(full.headers.get("accept-ranges")).toBe("bytes");
    const etag = full.headers.get("etag");
    expect(etag).toBeTruthy();

    const notModified = await app.request(
      "http://127.0.0.1:43117/media/projects/p1/videos/clip.mp4",
      {
        headers: { "If-None-Match": etag! },
      },
    );
    expect(notModified.status).toBe(304);

    const partial = await app.request("http://127.0.0.1:43117/media/projects/p1/videos/clip.mp4", {
      headers: { Range: "bytes=2-5" },
    });
    expect(partial.status).toBe(206);
    expect(partial.headers.get("content-range")).toBe("bytes 2-5/10");
    expect(await partial.text()).toBe("2345");

    const invalidRange = await app.request(
      "http://127.0.0.1:43117/media/projects/p1/videos/clip.mp4",
      {
        headers: { Range: "bytes=50-60" },
      },
    );
    expect(invalidRange.status).toBe(416);

    const svg = await app.request("http://127.0.0.1:43117/media/projects/p1/images/icon.svg");
    expect(svg.status).toBe(200);
    expect(svg.headers.get("content-security-policy")).toBe("sandbox");

    await localUpload(
      { key: "explore/sample.png", data: Buffer.from("exp"), contentType: "image/png" },
      env,
    );
    const exploreRes = await app.request("http://127.0.0.1:43117/media/explore/sample.png");
    expect(exploreRes.status).toBe(200);

    await localUpload(
      { key: "users/u1/avatar.png", data: Buffer.from("av"), contentType: "image/png" },
      env,
    );
    const avatarRes = await app.request("http://127.0.0.1:43117/media/users/u1/avatar.png");
    expect(avatarRes.headers.get("cache-control")).toBe("private, no-cache");

    const blocked = await app.request("http://127.0.0.1:43117/media/agent-logs/private.json");
    expect(blocked.status).toBe(403);

    const rootBlocked = await app.request("http://127.0.0.1:43117/media/");
    expect(rootBlocked.status).toBe(403);

    const methodBlocked = await app.request(
      "http://127.0.0.1:43117/media/projects/p1/videos/clip.mp4",
      {
        method: "DELETE",
      },
    );
    expect(methodBlocked.status).toBe(405);
  });
});
