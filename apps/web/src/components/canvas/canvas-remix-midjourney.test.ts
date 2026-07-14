import assert from "node:assert/strict";
import test from "node:test";
import { createDefaultGenerationParams } from "@/lib/generation-params";
import type { GenerationTaskSummary } from "@repo/shared";
import { buildCanvasRemixDraft, createCanvasRemixParams } from "./canvas-remix";

const PROJECT_ID = "00000000-0000-4000-8000-000000000001";
const TASK_ID = "00000000-0000-4000-8000-000000000002";

function makeMidjourneyTask(): GenerationTaskSummary {
  return {
    id: TASK_ID,
    projectId: PROJECT_ID,
    userId: "user-1",
    type: "image_generate",
    source: "ui",
    status: "succeeded",
    priority: 0,
    requestPayload: {
      operation: "generate",
      payload: {
        projectId: PROJECT_ID,
        prompt: "editorial portrait",
        model: "midjourney-v8.2",
        aspectRatio: "4:5",
        imageSize: "2K",
        numberOfImages: 4,
        referenceImages: ["https://img.berryon.art/references/source.png"],
        midjourneyOptions: { hd: true, raw: true, referenceStrength: 1.6 },
      },
    },
    provider: "apimart",
    providerModel: "midjourney-v8.2",
    providerTaskId: null,
    providerRequestId: null,
    creditsReserved: 8,
    creditsReservationStatus: "consumed",
    errorCode: null,
    errorMessage: null,
    attemptCount: 0,
    queuePosition: null,
    etaSeconds: null,
    results: [
      {
        mediaId: "00000000-0000-4000-8000-000000000003",
        url: "https://img.berryon.art/results/generated.png",
        mediaType: "image",
      },
    ],
    startedAt: null,
    finishedAt: "2026-07-11T08:00:00.000Z",
    heartbeatAt: null,
    createdAt: "2026-07-11T07:59:00.000Z",
    updatedAt: "2026-07-11T08:00:00.000Z",
  };
}

test("Midjourney canvas Remix preserves fixed output count and options", () => {
  const result = buildCanvasRemixDraft(makeMidjourneyTask(), "shape:result");

  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.deepEqual(result.draft.midjourneyOptions, {
    hd: true,
    raw: true,
    referenceStrength: 1.6,
  });

  const params = createCanvasRemixParams(createDefaultGenerationParams(), result.draft);
  assert.equal(params.numberOfImages, 4);
  assert.deepEqual(params.midjourneyOptions, result.draft.midjourneyOptions);
});
