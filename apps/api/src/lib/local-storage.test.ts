import crypto from "node:crypto";
import { mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import * as fs from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  createSignedLocalUploadUrl,
  ensureLocalStorageRoot,
  localCopy,
  localDelete,
  localHead,
  localReadBytes,
  localReadJsonConditional,
  localUpload,
  localUploadJson,
  normalizeLocalStorageKey,
  verifySignedLocalUploadParams,
} from "./local-storage";

vi.mock("node:fs/promises", async (importOriginal) => {
  const original = await importOriginal<typeof import("node:fs/promises")>();
  return { ...original, link: vi.fn(original.link), writeFile: vi.fn(original.writeFile) };
});

describe("local-storage", () => {
  const dirs: string[] = [];

  function makeEnv(): NodeJS.ProcessEnv {
    const dir = mkdtempSync(path.join(tmpdir(), "berryon-fs-"));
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
    vi.mocked(fs.link).mockReset();
    vi.mocked(fs.writeFile).mockReset();
    for (const dir of dirs.splice(0)) {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it.each(["ENOTSUP", "EPERM"])("preserves the only winner on %s", async (code) => {
    const env = makeEnv();
    vi.mocked(fs.link).mockRejectedValue(Object.assign(new Error(code), { code }));
    const uploads = ["first", "second", "third"].map((value) => ({
      key: "key",
      data: Buffer.from(value),
      contentType: "text/plain",
      onlyIfAbsent: true,
    }));
    const results = await Promise.all(uploads.map((options) => localUpload(options, env)));
    expect(results.filter((r) => r.created)).toHaveLength(1);
    expect(await fs.readFile(path.join(env.LOCAL_STORAGE_ROOT!, "key"))).toEqual(
      uploads[results.findIndex((r) => r.created)]!.data,
    );
    expect(await fs.readdir(env.LOCAL_STORAGE_ROOT!)).toHaveLength(2);
  });

  it.each([false, true])("cleans partial writes on full disk (sidecar %s)", async (sidecar) => {
    const env = makeEnv();
    const actual = await vi.importActual<typeof fs>("node:fs/promises");
    if (sidecar) vi.mocked(fs.writeFile).mockImplementationOnce(actual.writeFile);
    vi.mocked(fs.writeFile).mockImplementationOnce(async (file) => {
      await actual.writeFile(file, "partial");
      throw new Error("ENOSPC");
    });
    await expect(
      localUpload({ key: "key", data: Buffer.from("data"), contentType: "text/plain" }, env),
    ).rejects.toThrow("ENOSPC");
    expect(
      (await fs.readdir(env.LOCAL_STORAGE_ROOT!, { recursive: true })).some((name) =>
        name.includes(".tmp-"),
      ),
    ).toBe(false);
  });

  it("rejects path traversal and Windows reserved names", () => {
    expect(() => normalizeLocalStorageKey("../etc/passwd")).toThrow();
    expect(() => normalizeLocalStorageKey("projects/a\\b.png")).toThrow();
    expect(() => normalizeLocalStorageKey("projects/CON.png")).toThrow();
    expect(() => normalizeLocalStorageKey(".meta/secret.json")).toThrow();
    expect(normalizeLocalStorageKey("/projects/p1/images/a.png")).toBe("projects/p1/images/a.png");
  });

  it("uploads, preserves sidecar metadata, enforces onlyIfAbsent, copies, and deletes", async () => {
    const env = makeEnv();
    await ensureLocalStorageRoot(env);

    const payload = Buffer.from("hello-berryon");
    const sha256Hex = crypto.createHash("sha256").update(payload).digest("hex");
    const first = await localUpload(
      {
        key: "projects/p1/images/a.png",
        data: payload,
        contentType: "image/png",
        metadata: { "upload-version": "1", width: "640", height: "480", "mime-type": "image/png" },
        onlyIfAbsent: true,
        sha256Hex,
      },
      env,
    );
    expect(first.created).toBe(true);
    expect(first.size).toBe(payload.length);

    const second = await localUpload(
      {
        key: "projects/p1/images/a.png",
        data: Buffer.from("different"),
        contentType: "image/png",
        onlyIfAbsent: true,
      },
      env,
    );
    expect(second.created).toBe(false);

    const head = await localHead("projects/p1/images/a.png", env);
    expect(head?.size).toBe(payload.length);
    expect(head?.metadata?.width).toBe("640");
    expect(head?.contentType).toBe("image/png");

    const bytes = await localReadBytes("projects/p1/images/a.png", 1024, undefined, env);
    expect(bytes.toString("utf8")).toBe("hello-berryon");

    await localCopy("projects/p1/images/a.png", "assets/u1/copy.png", env);
    const copyHead = await localHead("assets/u1/copy.png", env);
    expect(copyHead?.metadata?.width).toBe("640");

    await localDelete("projects/p1/images/a.png", env);
    expect(await localHead("projects/p1/images/a.png", env)).toBeNull();
  });

  it("supports conditional JSON reads with etags", async () => {
    const env = makeEnv();
    await localUploadJson({ key: "agent-logs/r1.json", value: { ok: true } }, env);
    const res1 = await localReadJsonConditional(
      { key: "agent-logs/r1.json", maxBytes: 1024, timeoutMs: 5000 },
      env,
    );
    expect(res1.status).toBe("ok");
    if (res1.status === "ok") {
      expect(JSON.parse(res1.text)).toEqual({ ok: true });
      const res2 = await localReadJsonConditional(
        { key: "agent-logs/r1.json", ifNoneMatch: res1.etag, maxBytes: 1024, timeoutMs: 5000 },
        env,
      );
      expect(res2.status).toBe("not_modified");
    }
  });

  it("signs and verifies local upload URLs", () => {
    const env = makeEnv();
    const signed = createSignedLocalUploadUrl(
      "generation-staging/uploads/1.png",
      "image/png",
      60,
      128,
      env,
    );
    const parsed = new URL(signed.uploadUrl);
    const verified = verifySignedLocalUploadParams(
      {
        key: parsed.searchParams.get("key") ?? "",
        ct: parsed.searchParams.get("ct") ?? "",
        exp: parsed.searchParams.get("exp") ?? "",
        len: parsed.searchParams.get("len") ?? undefined,
        sig: parsed.searchParams.get("sig") ?? "",
      },
      env,
    );
    expect(verified).toEqual({
      valid: true,
      key: "generation-staging/uploads/1.png",
      contentType: "image/png",
      contentLength: 128,
    });

    const tampered = verifySignedLocalUploadParams(
      {
        key: "generation-staging/uploads/2.png",
        ct: "image/png",
        exp: parsed.searchParams.get("exp") ?? "",
        len: "128",
        sig: parsed.searchParams.get("sig") ?? "",
      },
      env,
    );
    expect(tampered.valid).toBe(false);
  });

  it("blocks symlink escapes and heals zero-byte orphan objects without sidecars", async () => {
    const env = makeEnv();
    const outsideDir = mkdtempSync(path.join(tmpdir(), "berryon-outside-"));
    dirs.push(outsideDir);
    await ensureLocalStorageRoot(env);
    symlinkSync(outsideDir, path.join(env.LOCAL_STORAGE_ROOT!, "escape"));
    await expect(
      localUpload(
        { key: "escape/pwn.txt", data: Buffer.from("x"), contentType: "text/plain" },
        env,
      ),
    ).rejects.toThrow(/symlink escapes/);

    const orphanKey = "projects/p1/images/orphan.png";
    const orphanFile = path.join(env.LOCAL_STORAGE_ROOT!, "projects", "p1", "images", "orphan.png");
    await localUpload({ key: orphanKey, data: Buffer.from("seed"), contentType: "image/png" }, env);
    await localDelete(orphanKey, env);
    await ensureLocalStorageRoot(env);
    const { mkdirSync } = await import("node:fs");
    mkdirSync(path.dirname(orphanFile), { recursive: true });
    writeFileSync(orphanFile, Buffer.alloc(0));
    const healed = await localUpload(
      {
        key: orphanKey,
        data: Buffer.from("healed"),
        contentType: "image/png",
        onlyIfAbsent: true,
      },
      env,
    );
    expect(healed.created).toBe(true);
    expect((await localReadBytes(orphanKey, 1024, undefined, env)).toString("utf8")).toBe("healed");
  });
});
