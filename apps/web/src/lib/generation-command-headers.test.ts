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
        "@/lib/generation-command-headers": load("./generation-command-headers.ts", {
          "@/env": { env: { VITE_TURNSTILE_SITE_KEY: "test" } },
          "@/lib/api": { ApiError },
          "@/components/auth/turnstile-widget": {
            ensureGenerationTurnstileClearance: async (
              _key: string,
              _url: string,
              refresh: boolean,
            ) => {
              checks.push(refresh);
            },
            clearGenerationClearanceCache: () => checks.push("cleared"),
          },
        }),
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
    if (failure === "network") assert.deepEqual(checks, [false]);
    if (failure === "clearance") assert.deepEqual(checks, [false, true]);
    if (failure === "repeated-clearance") assert.deepEqual(checks, [false, true, "cleared"]);
  }
});

test("flow submissions reuse the persisted run key without claiming legacy canvas storage", async () => {
  const sent: string[] = [];
  const caps: unknown[] = [];
  const post = async (
    body: { json: { approvedMicroUsd?: number } },
    { headers }: { headers: Record<string, string> },
  ) => {
    sent.push(headers["Idempotency-Key"]);
    caps.push(body.json.approvedMicroUsd);
    return { json: async () => ({ success: true, data: { task: { id: "accepted" } } }) };
  };
  const module = load<{
    submitImageTask: typeof import("./generation-task-submissions").submitImageTask;
    submitVideoTask: typeof import("./generation-task-submissions").submitVideoTask;
  }>("./generation-task-submissions.ts", {
    "@/i18n": { i18n: { t: (key: string) => key } },
    "@/lib/generation-command-headers": load("./generation-command-headers.ts", {
      "@/env": { env: {} },
      "@/lib/api": { ApiError: class ApiError extends Error {} },
    }),
    "@/lib/generation-submission-attempt": {
      getGenerationSubmissionKey: () => {
        throw new Error("Legacy canvas storage must not be used");
      },
    },
    "@/lib/api": {
      api: { api: { "ai-images": { generate: { $post: post }, video: { $post: post } } } },
    },
  });
  const approval = { approvedMicroUsd: 123, beforePost: () => {} };
  await module.submitImageTask({} as never, "persisted-image-run", approval);
  await module.submitImageTask({} as never, "persisted-image-run", approval);
  await module.submitVideoTask({} as never, "persisted-video-run", approval);
  await module.submitImageTask({} as never, "design-image", { approvedMicroUsd: 144000 });
  await module.submitVideoTask({} as never, "design-video", { approvedMicroUsd: 2126400 });
  assert.deepEqual(caps, [123, 123, 123, 144000, 2126400]);
  const interrupted = {
    ...approval,
    beforePost: () => {
      throw new Error("stopped");
    },
  };
  await assert.rejects(module.submitVideoTask({} as never, "stopped", interrupted), /stopped/);
  assert.deepEqual(sent, [
    "persisted-image-run",
    "persisted-image-run",
    "persisted-video-run",
    "design-image",
    "design-video",
  ]);
});

test("editing commands preserve their keys and carry the approved ceiling only for Cloud", async () => {
  const operations = [
    ["submitVideoEditTask", "edit-video"],
    ["submitUpscaleTask", "upscale"],
    ["submitBackgroundRemovalTask", "remove-background"],
    ["submitVectorizeTask", "vectorize"],
    ["submitDecomposeTask", "decompose"],
    ["submitAngleTask", "angle"],
    ["submitExpandTask", "expand"],
    ["submitInpaintTask", "inpaint"],
  ] as const;
  for (const billingEnabled of [true, false]) {
    const requests: unknown[] = [];
    const endpoints = Object.fromEntries(
      operations.map(([, endpoint]) => [
        endpoint,
        {
          $post: async (
            { json }: { json: Record<string, unknown> },
            { headers }: { headers: Record<string, string> },
          ) => {
            requests.push([endpoint, headers["Idempotency-Key"], { ...json }]);
            return { json: async () => ({ success: true, data: { task: { id: "accepted" } } }) };
          },
        },
      ]),
    );
    const commands = load<typeof import("./generation-task-submissions")>(
      "./generation-task-submissions.ts",
      {
        "@/i18n": { i18n: { t: (key: string) => key } },
        "@/lib/billing-display": { isBillingEnabled: () => billingEnabled },
        "@/lib/api": { api: { api: { "ai-images": endpoints } } },
        "@/lib/generation-command-headers": load("./generation-command-headers.ts", {
          "@/env": { env: {} },
          "@/lib/api": { ApiError: class ApiError extends Error {} },
        }),
      },
    );
    const input = Object.freeze({ projectId: "project" });
    for (const [method, endpoint] of operations) {
      for (const cap of [134_400, 0, undefined]) {
        const key = `attempt-${endpoint}`;
        await commands[method](input as never, key, cap);
        const body =
          billingEnabled && cap !== undefined ? { ...input, approvedMicroUsd: cap } : input;
        assert.deepEqual(requests.pop(), [endpoint, key, body]);
      }
    }
  }
});
