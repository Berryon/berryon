import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";
import { transformSync } from "esbuild";

function load<T>(file: string, dependencies: Record<string, unknown>): T {
  const module = { exports: {} };
  const code = transformSync(readFileSync(new URL(file, import.meta.url), "utf8"), {
    loader: "ts",
    format: "cjs",
  }).code;
  runInNewContext(code, { module, crypto, require: (name: string) => dependencies[name] ?? {} });
  return module.exports as T;
}

test("generation verifies without a user-role query whenever a site key is configured", async () => {
  for (const siteKey of ["test", undefined]) {
    const checks: unknown[][] = [];
    const { ensureAppGenerationClearance, generationCommandHeaders } = load<{
      ensureAppGenerationClearance: () => Promise<void>;
      generationCommandHeaders: (options?: {
        refreshClearance?: boolean;
      }) => Promise<Record<string, string>>;
    }>("./generation-command-headers.ts", {
      "@/env": { env: { VITE_TURNSTILE_SITE_KEY: siteKey, VITE_API_URL: "https://example.com" } },
      "@/components/auth/turnstile-widget": {
        ensureGenerationTurnstileClearance: async (...args: unknown[]) => {
          checks.push(args);
        },
      },
    });
    await ensureAppGenerationClearance();
    const headers = await generationCommandHeaders();
    await generationCommandHeaders({ refreshClearance: true });
    assert.ok(headers["Idempotency-Key"]);
    assert.deepEqual(
      checks,
      siteKey
        ? [
            [siteKey, "https://example.com", false],
            [siteKey, "https://example.com", false],
            [siteKey, "https://example.com", true],
          ]
        : [],
    );
  }
});

test("a clearance rejection retries once with the same key; network errors never auto-retry", async () => {
  class ApiError extends Error {
    constructor(public code: string) {
      super(code);
    }
  }
  for (const failure of ["clearance", "network", "repeated-clearance"]) {
    const keys: string[] = [];
    const checks: unknown[] = [];
    let completed = 0;
    const { submitImageTask } = load<{ submitImageTask: (input: unknown) => Promise<unknown> }>(
      "./generation-task-submissions.ts",
      {
        "@/i18n": { i18n: { t: (key: string) => key } },
        "@/lib/generation-command-headers": {
          generationCommandHeaders: async (options: unknown) => {
            checks.push(options);
            return { "Idempotency-Key": "unused" };
          },
        },
        "@/lib/generation-submission-attempt": {
          getGenerationSubmissionKey: () => ({
            id: "stable-key",
            complete: () => {
              completed++;
            },
          }),
        },
        "@/lib/api": {
          ApiError,
          api: {
            api: {
              "ai-images": {
                generate: {
                  $post: async (
                    _body: unknown,
                    { headers }: { headers: Record<string, string> },
                  ) => {
                    keys.push(headers["Idempotency-Key"]);
                    if (failure === "network") throw new TypeError("offline");
                    if (keys.length === 1 || failure === "repeated-clearance")
                      throw new ApiError("GENERATION_CLEARANCE_REQUIRED");
                    return {
                      json: async () => ({ success: true, data: { task: { id: "accepted" } } }),
                    };
                  },
                },
              },
            },
          },
        },
      },
    );
    const pending = submitImageTask({ projectId: "p" });
    if (failure === "clearance") {
      await pending;
      assert.equal(completed, 1);
    } else {
      await assert.rejects(pending);
      assert.equal(completed, 0);
    }
    assert.deepEqual(keys, failure === "network" ? ["stable-key"] : ["stable-key", "stable-key"]);
    if (failure !== "network")
      assert.equal((checks[1] as { refreshClearance: boolean }).refreshClearance, true);
  }
});

test("flow submissions reuse the persisted run key without claiming legacy canvas storage", async () => {
  const sent: string[] = [];
  const post = async (_body: unknown, { headers }: { headers: Record<string, string> }) => {
    sent.push(headers["Idempotency-Key"]);
    return { json: async () => ({ success: true, data: { task: { id: "accepted" } } }) };
  };
  const module = load<{
    submitImageTask: (input: unknown, key: string) => Promise<unknown>;
    submitVideoTask: (input: unknown, key: string) => Promise<unknown>;
  }>("./generation-task-submissions.ts", {
    "@/i18n": { i18n: { t: (key: string) => key } },
    "@/lib/generation-command-headers": { generationCommandHeaders: async () => ({}) },
    "@/lib/generation-submission-attempt": {
      getGenerationSubmissionKey: () => {
        throw new Error("Legacy canvas storage must not be used");
      },
    },
    "@/lib/api": {
      api: { api: { "ai-images": { generate: { $post: post }, video: { $post: post } } } },
    },
  });
  await module.submitImageTask({}, "persisted-image-run");
  await module.submitImageTask({}, "persisted-image-run");
  await module.submitVideoTask({}, "persisted-video-run");
  assert.deepEqual(sent, ["persisted-image-run", "persisted-image-run", "persisted-video-run"]);
});
