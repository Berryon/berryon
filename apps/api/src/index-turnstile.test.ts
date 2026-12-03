import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";

import app from "./index";

vi.mock("./lib/generation-clearance-policy", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./lib/generation-clearance-policy")>()),
  requiresGenerationClearance: async () => ({ required: true, reason: "new_account" }),
}));
vi.mock("./lib/mock-session", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./lib/mock-session")>()),
  getSessionOrMock: async () => ({ user: { id: "fixture" }, session: { id: "session" } }),
}));
vi.mock("./lib/generation-clearance-service", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./lib/generation-clearance-service")>()),
  getGenerationClearanceExpiry: async () => null,
}));

const source = readFileSync(new URL("./index.ts", import.meta.url), "utf8");

describe("Turnstile configuration", () => {
  it("retains IP blocking and auth rate limiting", () => {
    expect(source).toContain('baseApp.use("/api/*", rejectBlockedIp);');
    expect(source).toContain('ipRateLimit("auth", AUTH_IP_LIMIT)');
  });

  it("requires clearance for every mounted generation command, including new POST routes", async () => {
    const nonGeneration = new Set([
      "/api/ai-images/upload",
      "/api/ai-images/presign",
      "/api/ai-images/presign/confirm",
      "/api/ai-videos/presign",
      "/api/ai-videos/presign/confirm",
      "/api/generation-tasks/browse",
      "/api/generation-tasks/status",
      "/api/generation-tasks/cancel",
      "/api/generation-tasks/delete",
      "/api/marketing-tools/upload",
      "/api/marketing-tools/upload/confirm",
      "/api/marketing-tools/upload/reference",
      "/api/marketing-tools/upload/reference/confirm",
      "/api/marketing-tools/status",
      "/api/marketing-tools/history",
      "/api/marketing-tools/import-media",
      "/api/marketing-tools/continue",
    ]);
    const commands = new Set(
      app.routes
        .filter(
          ({ method, path }) =>
            method === "POST" &&
            /^\/api\/(ai-images|ai-videos|marketing-tools|generation-tasks)\//.test(path) &&
            !nonGeneration.has(path),
        )
        .map(({ path }) => path),
    );
    expect(commands.has("/api/marketing-tools/video/private-avatar")).toBe(true);
    expect(commands.has("/api/ai-images/generate")).toBe(true);
    expect(commands.has("/api/generation-tasks/retry")).toBe(true);
    for (const path of commands) {
      const response = await app.request(path, { method: "POST" });
      expect(response.status, path).toBe(403);
      expect(await response.json(), path).toMatchObject({
        error: { code: "GENERATION_CLEARANCE_REQUIRED" },
      });
    }
    const oversized = await app.request("/api/marketing-tools/video/private-avatar", {
      method: "POST",
      body: "x".repeat(256 * 1024 + 1),
    });
    expect(oversized.status).toBe(413);
  });
});
