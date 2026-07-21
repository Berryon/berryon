import { Hono } from "hono";
import { describe, expect, it, vi } from "vitest";

import { errors } from "../../lib/response";
import { servicesMiddleware } from "../../middleware/services";
import { createMockServices } from "../../test/mocks";

let session: { user: { id: string; email: string; name: string }; session: { id: string } } | null =
  {
    user: { id: "admin", email: "admin@example.com", name: "Admin" },
    session: { id: "session" },
  };

vi.mock("../../lib/mock-session", () => ({
  getSessionOrMock: vi.fn(async () => session),
}));

import {
  EditTextLabIdentityError,
  type createEditTextLabWorkflow,
} from "../../lib/edit-text-lab/workflow";
import { createEditTextLabRoute } from "./edit-text-lab";

const sample = {
  sampleId: "wellness-packaging" as const,
  titleKey: "title",
  scenarioKey: "scenario",
  sourceAssetPath: "fixture.png",
  promptAssetPath: "prompt.txt",
  sourceUrl: "https://img.example/source.png",
  sourceSha256: "a".repeat(64),
  dimensions: { width: 1024, height: 1024 },
  defaultSourceText: "OLD",
  defaultReplacementText: "NEW",
  expectedRegion: {
    text: "OLD",
    polygon: [
      { x: 0.4, y: 0.4 },
      { x: 0.6, y: 0.4 },
      { x: 0.6, y: 0.6 },
      { x: 0.4, y: 0.6 },
    ],
    bbox: { x: 0.4, y: 0.4, width: 0.2, height: 0.2 },
  },
  provenance: {
    kind: "berryon-generated" as const,
    model: "test",
    generatedAt: "2026-07-21",
    promptAssetPath: "prompt.txt",
    usage: "internal-eval" as const,
  },
};

function createApp(
  options: { production?: boolean; workflow?: ReturnType<typeof createEditTextLabWorkflow> } = {},
) {
  const { aiService, r2Service } = createMockServices();
  const app = new Hono();
  app.use("*", servicesMiddleware({ aiService, r2Service }));
  app.route(
    "/edit-text-lab",
    createEditTextLabRoute({
      requireDevEnvironment: async (c, next) => {
        if (options.production) return errors.notFound(c);
        await next();
      },
      workflow:
        options.workflow ??
        ({
          prepare: async () => [sample],
          recognize: async () => ({
            recognitionId: "recognition-1",
            status: "failed" as const,
            errorCode: "OCR_FAILED" as const,
            sampleId: sample.sampleId,
            sourceUrl: sample.sourceUrl,
            sourceSha256: sample.sourceSha256,
            dimensions: sample.dimensions,
            providerRequestId: null,
            durationMs: 2,
            regions: [],
          }),
          run: async () => ({
            status: "succeeded" as const,
            errorCode: null,
            artifacts: {
              maskUrl: "https://img.example/mask.png",
              rawUrl: "https://img.example/raw.png",
            },
          }),
        } as unknown as ReturnType<typeof createEditTextLabWorkflow>),
    }),
  );
  return app;
}

const runRequest = {
  sampleId: "wellness-packaging",
  recognitionId: "recognition-1",
  selectedRegionId: null,
  sourceText: "OLD",
  replacementText: "NEW",
  polygon: [
    { x: 0.4, y: 0.4 },
    { x: 0.6, y: 0.4 },
    { x: 0.6, y: 0.6 },
    { x: 0.4, y: 0.6 },
  ],
};

describe("Edit Text Lab dev routes", () => {
  it("keeps the existing production, admin, and session guards", async () => {
    process.env.ADMIN_EMAILS = "admin@example.com";
    session = {
      user: { id: "admin", email: "admin@example.com", name: "Admin" },
      session: { id: "s" },
    };
    expect(
      (
        await createApp({ production: true }).request("/edit-text-lab/prepare", {
          method: "POST",
          body: "{}",
        })
      ).status,
    ).toBe(404);
    session = {
      user: { id: "user", email: "user@example.com", name: "User" },
      session: { id: "s" },
    };
    expect(
      (await createApp().request("/edit-text-lab/prepare", { method: "POST", body: "{}" })).status,
    ).toBe(403);
    session = null;
    expect(
      (await createApp().request("/edit-text-lab/prepare", { method: "POST", body: "{}" })).status,
    ).toBe(401);
  });

  it("prepares samples and stores a failed recognition identity", async () => {
    process.env.ADMIN_EMAILS = "admin@example.com";
    session = {
      user: { id: "admin", email: "admin@example.com", name: "Admin" },
      session: { id: "s" },
    };
    const app = createApp();
    const prepare = await app.request("/edit-text-lab/prepare", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}",
    });
    expect(await prepare.json()).toMatchObject({
      success: true,
      data: { samples: [{ sampleId: "wellness-packaging" }] },
    });
    const recognize = await app.request("/edit-text-lab/recognize", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sampleId: "wellness-packaging" }),
    });
    expect(await recognize.json()).toMatchObject({
      success: true,
      data: { recognitionId: "recognition-1", status: "failed", errorCode: "OCR_FAILED" },
    });
  });

  it("returns valid run unions at HTTP 200 and identity errors through normal errors", async () => {
    process.env.ADMIN_EMAILS = "admin@example.com";
    session = {
      user: { id: "admin", email: "admin@example.com", name: "Admin" },
      session: { id: "s" },
    };
    const app = createApp();
    const success = await app.request("/edit-text-lab/run", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(runRequest),
    });
    expect(success.status).toBe(200);
    expect(await success.json()).toMatchObject({ success: true, data: { status: "succeeded" } });

    const expectedFailureWorkflow = {
      prepare: async () => [sample],
      recognize: async () => {
        throw new EditTextLabIdentityError("unknown-sample");
      },
      run: async () => ({
        status: "failed" as const,
        errorCode: "OUTPUT_SIZE_MISMATCH",
        errorStage: "output-validation",
        artifacts: {
          maskUrl: "https://img.example/mask.png",
          rawUrl: "https://img.example/raw.png",
          protectedUrl: null,
        },
      }),
    } as unknown as ReturnType<typeof createEditTextLabWorkflow>;
    const expectedFailure = await createApp({ workflow: expectedFailureWorkflow }).request(
      "/edit-text-lab/run",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(runRequest),
      },
    );
    expect(expectedFailure.status).toBe(200);
    expect(await expectedFailure.json()).toMatchObject({
      success: true,
      data: {
        status: "failed",
        errorCode: "OUTPUT_SIZE_MISMATCH",
        artifacts: { rawUrl: expect.any(String) },
      },
    });

    const expiredWorkflow = {
      prepare: async () => [sample],
      recognize: async () => {
        throw new EditTextLabIdentityError("unknown-sample");
      },
      run: async () => {
        throw new EditTextLabIdentityError("recognition-expired");
      },
    } as unknown as ReturnType<typeof createEditTextLabWorkflow>;
    const expired = await createApp({ workflow: expiredWorkflow }).request("/edit-text-lab/run", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(runRequest),
    });
    expect(expired.status).toBe(409);

    const mismatchWorkflow = {
      ...expiredWorkflow,
      run: async () => {
        throw new EditTextLabIdentityError("recognition-mismatch");
      },
    } as unknown as ReturnType<typeof createEditTextLabWorkflow>;
    const mismatch = await createApp({ workflow: mismatchWorkflow }).request("/edit-text-lab/run", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(runRequest),
    });
    expect(mismatch.status).toBe(409);

    const unknownWorkflow = {
      ...expiredWorkflow,
      recognize: async () => {
        throw new EditTextLabIdentityError("unknown-sample");
      },
    } as unknown as ReturnType<typeof createEditTextLabWorkflow>;
    const unknown = await createApp({ workflow: unknownWorkflow }).request(
      "/edit-text-lab/recognize",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sampleId: "cafe-menu" }),
      },
    );
    expect(unknown.status).toBe(404);
  });
});
