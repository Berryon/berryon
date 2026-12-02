import {
  EDIT_TEXT_LAB_SAMPLE_IDS,
  editTextLabPrepareResponseSchema,
  editTextLabRecognizeResponseSchema,
  editTextLabRunRequestSchema,
  editTextLabRunResponseSchema,
} from "@repo/shared";
import { Hono } from "hono";
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  type createEditTextLabWorkflow,
  EditTextLabIdentityError,
} from "../../lib/edit-text-lab/workflow";
import { errors } from "../../lib/response";
import { servicesMiddleware } from "../../middleware/services";
import { createMockServices } from "../../test/mocks";
import { createEditTextLabRoute } from "./edit-text-lab";

let session: {
  user: { id: string; email: string; emailVerified: boolean; name: string };
  session: { id: string };
} | null;

vi.mock("../../lib/mock-session", () => ({
  getSessionOrMock: vi.fn(async () => session),
}));

const polygon = [
  { x: 0.4, y: 0.4 },
  { x: 0.6, y: 0.4 },
  { x: 0.6, y: 0.6 },
  { x: 0.4, y: 0.6 },
];
const dimensions = { width: 1024, height: 1024 };

const prepareResponse = editTextLabPrepareResponseSchema.parse({
  samples: EDIT_TEXT_LAB_SAMPLE_IDS.map((sampleId) => ({
    sampleId,
    titleKey: `samples.${sampleId}.title`,
    scenarioKey: `samples.${sampleId}.scenario`,
    sourceAssetPath: `fixtures/${sampleId}.png`,
    promptAssetPath: `fixtures/${sampleId}.txt`,
    sourceUrl: `https://img.example/${sampleId}.png`,
    sourceSha256: "a".repeat(64),
    dimensions,
    defaultSourceText: "OLD",
    defaultReplacementText: "NEW",
    expectedRegion: {
      text: "OLD",
      polygon,
      bbox: { x: 0.4, y: 0.4, width: 0.2, height: 0.2 },
    },
    provenance: {
      kind: "berryon-generated",
      model: "test",
      generatedAt: "2026-07-21",
      promptAssetPath: `fixtures/${sampleId}.txt`,
      usage: "internal-eval",
    },
  })),
});
const sample = prepareResponse.samples[0];

const recognition = editTextLabRecognizeResponseSchema.parse({
  recognitionId: "recognition-1",
  status: "failed",
  errorCode: "OCR_FAILED",
  sampleId: sample.sampleId,
  sourceUrl: sample.sourceUrl,
  sourceSha256: sample.sourceSha256,
  dimensions: sample.dimensions,
  providerRequestId: null,
  durationMs: 2,
  regions: [],
});

const runRequest = editTextLabRunRequestSchema.parse({
  sampleId: sample.sampleId,
  recognitionId: recognition.recognitionId,
  selectedRegionId: null,
  sourceText: "OLD",
  replacementText: "NEW",
  polygon,
});

const runEvidence = {
  sampleId: sample.sampleId,
  recognitionId: recognition.recognitionId,
  sourceUrl: sample.sourceUrl,
  sourceSha256: sample.sourceSha256,
  dimensions: sample.dimensions,
  sourceText: runRequest.sourceText,
  replacementText: runRequest.replacementText,
  expectedReplacementText: sample.defaultReplacementText,
  groundTruthRegionIou: 1,
  polygon: runRequest.polygon,
  recognition,
  providerRequestIds: { recognition: null, edit: "edit-1", verification: "verify-1" },
  timings: {
    ocrMs: 2,
    maskMs: 1,
    editMs: 2,
    compositeMs: 1,
    verificationMs: 1,
    totalMs: 7,
  },
};

const successfulRun = editTextLabRunResponseSchema.parse({
  ...runEvidence,
  status: "succeeded",
  errorCode: null,
  artifacts: {
    maskUrl: "https://img.example/mask.png",
    maskSha256: "b".repeat(64),
    rawUrl: "https://img.example/raw.png",
    protectedUrl: "https://img.example/protected.png",
    differenceUrl: "https://img.example/difference.png",
  },
  pixelMetrics: { outsideMaskChangedPixelCount: 0, outsideMaskChangedPercentage: 0 },
  verification: {
    status: "succeeded",
    errorCode: null,
    postEditText: "NEW",
    normalizedTextMatch: true,
    oldTextDetected: false,
    automaticPass: true,
  },
});

const failedRun = editTextLabRunResponseSchema.parse({
  ...runEvidence,
  status: "failed",
  errorCode: "OUTPUT_SIZE_MISMATCH",
  errorStage: "output-validation",
  artifacts: {
    maskUrl: "https://img.example/mask.png",
    maskSha256: "b".repeat(64),
    rawUrl: "https://img.example/raw.png",
    protectedUrl: null,
    differenceUrl: null,
  },
  pixelMetrics: null,
  verification: null,
  timings: { ...runEvidence.timings, compositeMs: null, verificationMs: null },
});

type Workflow = ReturnType<typeof createEditTextLabWorkflow>;

function workflow(overrides: Partial<Workflow> = {}): Workflow {
  return {
    prepare: overrides.prepare ?? (async () => prepareResponse.samples),
    recognize: overrides.recognize ?? (async () => recognition),
    run: overrides.run ?? (async () => successfulRun),
  };
}

function createApp(options: { production?: boolean; workflow?: Workflow } = {}) {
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
      workflow: options.workflow ?? workflow(),
    }),
  );
  return app;
}

function post(app: Hono, path: string, body: object) {
  return app.request(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

function successData(body: unknown): unknown {
  if (typeof body !== "object" || body === null || !("data" in body)) {
    throw new Error("Expected an API success envelope");
  }
  return body.data;
}

beforeEach(() => {
  process.env.ADMIN_EMAILS = "admin@example.com";
  session = {
    user: { id: "admin", email: "admin@example.com", name: "Admin", emailVerified: true },
    session: { id: "session" },
  };
});

describe("Edit Text Lab dev routes", () => {
  it("keeps the existing production, admin, and session guards", async () => {
    expect((await post(createApp({ production: true }), "/edit-text-lab/prepare", {})).status).toBe(
      404,
    );

    session = {
      user: { id: "user", email: "user@example.com", name: "User", emailVerified: true },
      session: { id: "session" },
    };
    expect((await post(createApp(), "/edit-text-lab/prepare", {})).status).toBe(403);

    session = null;
    expect((await post(createApp(), "/edit-text-lab/prepare", {})).status).toBe(401);
  });

  it("returns schema-valid prepare and failed-recognition responses", async () => {
    const app = createApp();
    const prepare = await post(app, "/edit-text-lab/prepare", {});
    const prepareBody = await prepare.json();
    expect(prepare.status).toBe(200);
    expect(editTextLabPrepareResponseSchema.parse(successData(prepareBody))).toEqual(
      prepareResponse,
    );

    const recognize = await post(app, "/edit-text-lab/recognize", {
      sampleId: sample.sampleId,
    });
    const recognizeBody = await recognize.json();
    expect(recognize.status).toBe(200);
    expect(editTextLabRecognizeResponseSchema.parse(successData(recognizeBody))).toEqual(
      recognition,
    );
  });

  it("returns schema-valid success and expected-failure run unions at HTTP 200", async () => {
    const success = await post(createApp(), "/edit-text-lab/run", runRequest);
    const successBody = await success.json();
    expect(success.status).toBe(200);
    expect(editTextLabRunResponseSchema.parse(successData(successBody))).toEqual(successfulRun);

    const expectedFailure = await post(
      createApp({ workflow: workflow({ run: async () => failedRun }) }),
      "/edit-text-lab/run",
      runRequest,
    );
    const failureBody = await expectedFailure.json();
    expect(expectedFailure.status).toBe(200);
    expect(editTextLabRunResponseSchema.parse(successData(failureBody))).toEqual(failedRun);
  });

  it("returns normal errors for expired, mismatched, and unknown recognition identity", async () => {
    const expired = await post(
      createApp({
        workflow: workflow({
          run: async () => {
            throw new EditTextLabIdentityError("recognition-expired");
          },
        }),
      }),
      "/edit-text-lab/run",
      runRequest,
    );
    expect(expired.status).toBe(409);

    const mismatch = await post(
      createApp({
        workflow: workflow({
          run: async () => {
            throw new EditTextLabIdentityError("recognition-mismatch");
          },
        }),
      }),
      "/edit-text-lab/run",
      runRequest,
    );
    expect(mismatch.status).toBe(409);

    const unknown = await post(
      createApp({
        workflow: workflow({
          recognize: async () => {
            throw new EditTextLabIdentityError("unknown-sample");
          },
        }),
      }),
      "/edit-text-lab/recognize",
      { sampleId: "cafe-menu" },
    );
    expect(unknown.status).toBe(404);
  });

  it("maps missing R2 configuration to service unavailable for recognize and run", async () => {
    const unavailable = () => {
      throw new Error("R2 storage is not configured");
    };
    const unavailableWorkflow = workflow({
      recognize: async () => unavailable(),
      run: async () => unavailable(),
    });

    const recognize = await post(
      createApp({ workflow: unavailableWorkflow }),
      "/edit-text-lab/recognize",
      { sampleId: sample.sampleId },
    );
    expect(recognize.status).toBe(503);
    expect(await recognize.json()).toMatchObject({
      success: false,
      error: { code: "SERVICE_UNAVAILABLE", message: "R2 storage is not configured" },
    });

    const run = await post(
      createApp({ workflow: unavailableWorkflow }),
      "/edit-text-lab/run",
      runRequest,
    );
    expect(run.status).toBe(503);
    expect(await run.json()).toMatchObject({
      success: false,
      error: { code: "SERVICE_UNAVAILABLE", message: "R2 storage is not configured" },
    });
  });
});
