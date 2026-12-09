import assert from "node:assert/strict";
import test from "node:test";
import { type GenerationTaskSummary, quoteImageMicroUsd } from "@repo/shared";
import type { SelectionState } from "@/hooks/use-selection-state";
import { createDefaultGenerationParams } from "@/lib/generation-params";
import {
  buildCanvasRemixDraft,
  createCanvasQuickEditParams,
  createCanvasRemixParams,
  createCanvasRemixReferenceImages,
  getCanvasImageQuoteReferenceCount,
  getCanvasImageRequestContext,
  getCanvasQuickEditPrompt,
  getCanvasRemixCandidate,
  getCanvasRemixPromptFocusKey,
  isCanvasQuickEditEligible,
  resolveCanvasManualReferenceUrls,
  resolveCanvasRemixDraft,
  shouldRestoreCanvasRemixPrompt,
} from "./canvas-remix";
import { getReferenceImageQuoteUrls } from "./reference-image-resolver";
import type { RefImage } from "./reference-image-row";

const PROJECT_ID = "00000000-0000-4000-8000-000000000001";
const TASK_ID = "00000000-0000-4000-8000-000000000002";
const RESULT_URL = "https://img.berryon.ai/results/generated.png";
const REFERENCE_URL = "https://img.berryon.ai/references/source.png";

test("reference quotes include moodboards, deduplicate inputs and tolerate oversized selections", () => {
  const quote = (refs: string[], moodboardRefs: string[] = []) =>
    quoteImageMicroUsd({
      modelId: "nano-banana-2.1",
      referenceImageCount: getCanvasImageQuoteReferenceCount(refs, moodboardRefs),
    }).supplierMicroUsd;
  assert.equal(quote([], [REFERENCE_URL]), 80_000);
  assert.equal(quote([REFERENCE_URL], [REFERENCE_URL, RESULT_URL]), 100_000);
  assert.equal(
    quote(Array.from({ length: 15 }, (_, i) => `https://img.berryon.ai/${i}.png`)),
    340_000,
  );
});

test("reference quotes retain pending and failed uploads while generation rejects them", () => {
  const refs: RefImage[] = [
    { id: "pending", src: "blob:pending", locked: false, status: "uploading" },
    { id: "ready", src: "blob:ready", uploadedSrc: REFERENCE_URL, locked: false },
    { id: "failed", src: "blob:failed", uploadedSrc: "", locked: false, status: "failed" },
  ];
  const quoteRefs = getReferenceImageQuoteUrls(refs);
  assert.deepEqual(quoteRefs, ["blob:pending", REFERENCE_URL, "blob:failed"]);
  const context = getCanvasImageRequestContext({
    selection: makeSelection(),
    manualReferenceImages: quoteRefs,
    orderedReferenceImages: quoteRefs,
  });
  assert.deepEqual(context.referenceImages, quoteRefs);
  assert.equal(getCanvasImageQuoteReferenceCount(context.referenceImages, [REFERENCE_URL]), 3);
  assert.equal(
    getCanvasImageQuoteReferenceCount(context.referenceImages, [REFERENCE_URL, RESULT_URL], 3),
    3,
  );
  for (const ref of [refs[0], refs[2]]) {
    assert.throws(() => resolveCanvasManualReferenceUrls([ref]), /local reference image/i);
  }
  const readyRefs = refs.map((ref) => ({
    ...ref,
    uploadedSrc: `https://img.berryon.ai/${ref.id}`,
  }));
  assert.equal(getCanvasImageQuoteReferenceCount(getReferenceImageQuoteUrls(readyRefs)), 3);
  assert.deepEqual(
    resolveCanvasManualReferenceUrls(readyRefs),
    getReferenceImageQuoteUrls(readyRefs),
  );
});

function makeTask(overrides: Partial<GenerationTaskSummary> = {}): GenerationTaskSummary {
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
        prompt: "compiled mountain house prompt",
        negativePrompt: "blurred text",
        model: "gpt-image-2",
        aspectRatio: "3:2",
        imageSize: "1K",
        numberOfImages: 2,
        referenceImages: [REFERENCE_URL],
        quality: "high",
        width: 1536,
        height: 1024,
      },
    },
    provider: "apimart",
    providerModel: "gpt-image-2",
    providerTaskId: null,
    providerRequestId: null,
    reservedMicroUsd: 12,
    reservationStatus: "consumed",
    errorCode: null,
    errorMessage: null,
    attemptCount: 0,
    queuePosition: null,
    etaSeconds: null,
    results: [
      { mediaId: "00000000-0000-4000-8000-000000000003", url: RESULT_URL, mediaType: "image" },
    ],
    startedAt: null,
    finishedAt: "2026-07-11T08:00:00.000Z",
    heartbeatAt: null,
    createdAt: "2026-07-11T07:59:00.000Z",
    updatedAt: "2026-07-11T08:00:00.000Z",
    ...overrides,
  };
}

test("buildCanvasRemixDraft preserves the complete source generation recipe", () => {
  const result = buildCanvasRemixDraft(makeTask(), "shape:result");

  assert.equal(result.ok, true);
  if (!result.ok) return;

  assert.deepEqual(result.draft, {
    sourceTaskId: TASK_ID,
    sourceShapeId: "shape:result",
    prompt: "compiled mountain house prompt",
    negativePrompt: "blurred text",
    model: "gpt-image-2",
    aspectRatio: "3:2",
    imageSize: "1K",
    numberOfImages: 2,
    referenceImages: [REFERENCE_URL],
    quality: "high",
    width: 1536,
    height: 1024,
  });
  assert.equal(result.draft.referenceImages.includes(RESULT_URL), false);
});

test("buildCanvasRemixDraft copies reference images instead of retaining task payload state", () => {
  const task = makeTask();
  const result = buildCanvasRemixDraft(task, "shape:result");
  assert.equal(result.ok, true);
  if (!result.ok) return;

  result.draft.referenceImages.push("https://img.berryon.ai/references/new.png");
  const payload = task.requestPayload as {
    payload: { referenceImages?: string[] };
  };
  assert.deepEqual(payload.payload.referenceImages, [REFERENCE_URL]);
});

for (const operation of ["upscale", "bg_remove", "expand", "decompose"] as const) {
  test(`buildCanvasRemixDraft rejects ${operation} tasks`, () => {
    const task = makeTask({
      requestPayload: {
        operation,
        payload: {},
      } as GenerationTaskSummary["requestPayload"],
    });

    assert.deepEqual(buildCanvasRemixDraft(task, "shape:result"), {
      ok: false,
      reason: "not-generate",
    });
  });
}

test("buildCanvasRemixDraft rejects video tasks", () => {
  const task = makeTask({
    type: "video_generate",
    requestPayload: {
      operation: "video_generate",
      payload: {
        projectId: PROJECT_ID,
        prompt: "camera move",
        model: "seedance-2.0",
        aspectRatio: "16:9",
        duration: 5,
      },
    },
  });

  assert.deepEqual(buildCanvasRemixDraft(task, "shape:result"), {
    ok: false,
    reason: "not-generate",
  });
});

test("buildCanvasRemixDraft rejects malformed generate payloads after unwrapping", () => {
  const task = makeTask({
    requestPayload: {
      operation: "generate",
      payload: {
        projectId: PROJECT_ID,
        prompt: 42,
        model: "gpt-image-2",
        aspectRatio: "3:2",
        imageSize: "1K",
        numberOfImages: 1,
      },
    } as unknown as GenerationTaskSummary["requestPayload"],
  });

  assert.deepEqual(buildCanvasRemixDraft(task, "shape:result"), {
    ok: false,
    reason: "invalid-payload",
  });
});

test("buildCanvasRemixDraft rejects source settings that are no longer executable", () => {
  const task = makeTask({
    requestPayload: {
      operation: "generate",
      payload: {
        projectId: PROJECT_ID,
        prompt: "compiled mountain house prompt",
        model: "gpt-image-2",
        aspectRatio: "3:2",
        imageSize: "1K",
        numberOfImages: 1,
      },
    },
  });

  assert.deepEqual(buildCanvasRemixDraft(task, "shape:result"), {
    ok: false,
    reason: "unsupported-settings",
  });
});

function makeSelection(
  metaOverrides: Record<string, unknown> = {},
): Extract<SelectionState, { type: "single-image" }> {
  return {
    type: "single-image",
    shapeId: "shape:result",
    image: {
      id: "shape:result",
      src: RESULT_URL,
      meta: {
        source: "ai-generated",
        prompt: "compiled mountain house prompt",
        generation: {
          version: 1,
          taskId: TASK_ID,
          outputIndex: 0,
          status: "applied",
          mediaType: "image",
        },
        ...metaOverrides,
      },
    },
  };
}

test("getCanvasRemixCandidate accepts a completed bound AI image", () => {
  assert.deepEqual(getCanvasRemixCandidate(makeSelection()), {
    taskId: TASK_ID,
    sourceShapeId: "shape:result",
  });
});

test("getCanvasRemixCandidate rejects images without a recoverable completed generation", () => {
  assert.equal(getCanvasRemixCandidate({ type: "none" }), null);
  assert.equal(getCanvasRemixCandidate(makeSelection({ source: "upload" })), null);
  assert.equal(getCanvasRemixCandidate(makeSelection({ prompt: "   " })), null);
  assert.equal(getCanvasRemixCandidate(makeSelection({ generation: undefined })), null);
  assert.equal(
    getCanvasRemixCandidate(
      makeSelection({
        generation: {
          version: 1,
          taskId: TASK_ID,
          outputIndex: 0,
          status: "pending",
          mediaType: "image",
        },
      }),
    ),
    null,
  );
});

test("resolveCanvasRemixDraft uses a cached full task without refreshing", async () => {
  let refreshCount = 0;
  const resolution = await resolveCanvasRemixDraft(
    { taskId: TASK_ID, sourceShapeId: "shape:result" },
    {
      getTask: () => makeTask(),
      refreshTasks: async () => {
        refreshCount += 1;
        return [];
      },
      isCurrent: () => true,
    },
  );

  assert.equal(resolution.status, "eligible");
  assert.equal(refreshCount, 0);
});

test("resolveCanvasRemixDraft refreshes a missing task with payload included", async () => {
  const refreshCalls: Array<{ taskIds: string[]; includePayload?: boolean }> = [];
  const resolution = await resolveCanvasRemixDraft(
    { taskId: TASK_ID, sourceShapeId: "shape:result" },
    {
      getTask: () => undefined,
      refreshTasks: async (taskIds, options) => {
        refreshCalls.push({ taskIds, includePayload: options?.includePayload });
        return [makeTask()];
      },
      isCurrent: () => true,
    },
  );

  assert.equal(resolution.status, "eligible");
  assert.deepEqual(refreshCalls, [{ taskIds: [TASK_ID], includePayload: true }]);
});

test("resolveCanvasRemixDraft discards a refresh result after selection changes", async () => {
  let current = true;
  const resolution = await resolveCanvasRemixDraft(
    { taskId: TASK_ID, sourceShapeId: "shape:result" },
    {
      getTask: () => undefined,
      refreshTasks: async () => {
        current = false;
        return [makeTask()];
      },
      isCurrent: () => current,
    },
  );

  assert.deepEqual(resolution, { status: "stale" });
});

test("resolveCanvasRemixDraft marks a cold-store non-generate task ineligible", async () => {
  const resolution = await resolveCanvasRemixDraft(
    { taskId: TASK_ID, sourceShapeId: "shape:result" },
    {
      getTask: () => undefined,
      refreshTasks: async () => [
        makeTask({
          requestPayload: {
            operation: "bg_remove",
            payload: { imageData: REFERENCE_URL },
          },
        }),
      ],
      isCurrent: () => true,
    },
  );

  assert.deepEqual(resolution, { status: "ineligible" });
});

test("getCanvasImageRequestContext uses only inherited inputs during Remix", () => {
  const draftResult = buildCanvasRemixDraft(makeTask(), "shape:result");
  assert.equal(draftResult.ok, true);
  if (!draftResult.ok) return;

  assert.deepEqual(
    getCanvasImageRequestContext({
      selection: makeSelection(),
      manualReferenceImages: ["https://img.berryon.ai/references/manual.png"],
      orderedReferenceImages: ["https://img.berryon.ai/references/reordered.png"],
      activeMoodboardId: "00000000-0000-4000-8000-000000000004",
      remixDraft: draftResult.draft,
    }),
    {
      referenceImages: [REFERENCE_URL],
      negativePrompt: "blurred text",
      moodboardId: undefined,
    },
  );
});

test("resolveCanvasManualReferenceUrls skips hidden pending uploads during Remix", () => {
  const draftResult = buildCanvasRemixDraft(makeTask(), "shape:result");
  assert.equal(draftResult.ok, true);
  if (!draftResult.ok) return;

  assert.deepEqual(
    resolveCanvasManualReferenceUrls(
      [
        {
          id: "upload:pending",
          src: "blob:https://berryon.localhost/pending",
          locked: false,
          status: "uploading",
        },
      ],
      draftResult.draft,
    ),
    [],
  );
});

test("getCanvasImageRequestContext preserves selected references and Moodboard outside Remix", () => {
  assert.deepEqual(
    getCanvasImageRequestContext({
      selection: makeSelection(),
      manualReferenceImages: ["https://img.berryon.ai/references/manual.png"],
      activeMoodboardId: "00000000-0000-4000-8000-000000000004",
    }),
    {
      referenceImages: [RESULT_URL, "https://img.berryon.ai/references/manual.png"],
      negativePrompt: undefined,
      moodboardId: "00000000-0000-4000-8000-000000000004",
    },
  );
});

test("getCanvasImageRequestContext preserves an explicit reference order outside Remix", () => {
  const manualReference = "https://img.berryon.ai/references/manual.png";

  assert.deepEqual(
    getCanvasImageRequestContext({
      selection: makeSelection(),
      manualReferenceImages: [manualReference],
      orderedReferenceImages: [manualReference, RESULT_URL],
    }),
    {
      referenceImages: [manualReference, RESULT_URL],
      negativePrompt: undefined,
      moodboardId: undefined,
    },
  );
});

test("createCanvasRemixParams restores image settings without discarding the video draft", () => {
  const draftResult = buildCanvasRemixDraft(makeTask(), "shape:result");
  assert.equal(draftResult.ok, true);
  if (!draftResult.ok) return;

  const current = {
    ...createDefaultGenerationParams(),
    mediaMode: "video" as const,
    videoDuration: 9,
    videoAspectRatio: "16:9" as const,
  };
  const result = createCanvasRemixParams(current, draftResult.draft);

  assert.equal(result.mediaMode, "image");
  assert.equal(result.currentModel.id, "gpt-image-2");
  assert.equal(result.aspectRatio, "3:2");
  assert.equal(result.imageSize, "1K");
  assert.equal(result.numberOfImages, 2);
  assert.equal(result.quality, "high");
  assert.equal(result.width, 1536);
  assert.equal(result.height, 1024);
  assert.equal(result.videoDuration, 9);
  assert.equal(result.videoAspectRatio, "16:9");
});

test("Quick edit is eligible for every settled single image, even without a task recipe", () => {
  assert.equal(isCanvasQuickEditEligible(makeSelection()), true);
  for (const source of ["uploaded", "upscaled", "decomposed", undefined]) {
    const selection = makeSelection({ source, prompt: undefined, generation: undefined });
    assert.equal(getCanvasRemixCandidate(selection), null);
    assert.equal(isCanvasQuickEditEligible(selection), true);
  }
  for (const source of ["uploading", "generating", "decomposing", "draft"]) {
    assert.equal(isCanvasQuickEditEligible(makeSelection({ source })), false);
  }
  assert.equal(isCanvasQuickEditEligible({ type: "none" }), false);
  assert.equal(isCanvasQuickEditEligible({ type: "multi-image", count: 2, images: [] }), false);
});

test("Quick edit hydrates a recipe but leaves recipe-less images on the bar's own params", () => {
  const draftResult = buildCanvasRemixDraft(makeTask(), "shape:result");
  assert.equal(draftResult.ok, true);
  if (!draftResult.ok) return;
  const current = { ...createDefaultGenerationParams(), mediaMode: "video" as const };

  const hydrated = createCanvasQuickEditParams(current, "image", draftResult.draft);
  assert.equal(hydrated.mediaMode, "image");
  assert.equal(hydrated.currentModel.id, "gpt-image-2");
  assert.equal(getCanvasQuickEditPrompt("", "image", draftResult.draft), draftResult.draft.prompt);
  assert.equal(getCanvasQuickEditPrompt("my edit", "image", draftResult.draft), "my edit");

  const plain = createCanvasQuickEditParams(current, "image", null);
  assert.equal(plain.mediaMode, "image");
  assert.equal(plain.currentModel, current.currentModel);
  assert.equal(getCanvasQuickEditPrompt("", "image", null), "");
});

test("Motion switches to video with the selected image as the first frame", () => {
  const draftResult = buildCanvasRemixDraft(makeTask(), "shape:result");
  assert.equal(draftResult.ok, true);
  if (!draftResult.ok) return;
  const current = { ...createDefaultGenerationParams(), videoInputMode: "start-end" as const };

  const motion = createCanvasQuickEditParams(current, "video", draftResult.draft);
  assert.equal(motion.mediaMode, "video");
  assert.equal(motion.currentModel, current.currentModel);
  assert.equal(motion.videoInputMode, "first-frame");
  assert.equal(getCanvasQuickEditPrompt("", "video", draftResult.draft), "");
});

test("createCanvasRemixReferenceImages creates stable locked inherited references", () => {
  const draftResult = buildCanvasRemixDraft(makeTask(), "shape:result");
  assert.equal(draftResult.ok, true);
  if (!draftResult.ok) return;

  assert.deepEqual(createCanvasRemixReferenceImages(draftResult.draft), [
    {
      id: `remix:${TASK_ID}:0`,
      src: REFERENCE_URL,
      locked: true,
    },
  ]);
});

test("getCanvasRemixPromptFocusKey only focuses after Remix activation", () => {
  assert.equal(getCanvasRemixPromptFocusKey(false, 0), undefined);
  assert.equal(getCanvasRemixPromptFocusKey(false, 3), undefined);
  assert.equal(getCanvasRemixPromptFocusKey(true, 3), 3);
});

test("shouldRestoreCanvasRemixPrompt ignores failures after leaving the submitted session", () => {
  const draftResult = buildCanvasRemixDraft(makeTask(), "shape:result");
  assert.equal(draftResult.ok, true);
  if (!draftResult.ok) return;

  assert.equal(
    shouldRestoreCanvasRemixPrompt({
      submittedDraft: draftResult.draft,
      activeDraft: null,
      currentPrompt: "",
      submittedRequestToken: 1,
      activeRequestToken: 1,
    }),
    false,
  );
  assert.equal(
    shouldRestoreCanvasRemixPrompt({
      submittedDraft: draftResult.draft,
      activeDraft: draftResult.draft,
      currentPrompt: "newer user text",
      submittedRequestToken: 1,
      activeRequestToken: 1,
    }),
    false,
  );
  assert.equal(
    shouldRestoreCanvasRemixPrompt({
      submittedDraft: draftResult.draft,
      activeDraft: draftResult.draft,
      currentPrompt: "",
      submittedRequestToken: 1,
      activeRequestToken: 1,
    }),
    true,
  );
  assert.equal(
    shouldRestoreCanvasRemixPrompt({
      submittedDraft: draftResult.draft,
      activeDraft: draftResult.draft,
      currentPrompt: "",
      submittedRequestToken: 1,
      activeRequestToken: 2,
    }),
    false,
  );
});

test("createCanvasRemixReferenceImages exposes every inherited provider reference", () => {
  const draftResult = buildCanvasRemixDraft(makeTask(), "shape:result");
  assert.equal(draftResult.ok, true);
  if (!draftResult.ok) return;

  const referenceImages = Array.from(
    { length: 14 },
    (_, index) => `https://img.berryon.ai/references/${index}.png`,
  );
  const refs = createCanvasRemixReferenceImages({ ...draftResult.draft, referenceImages });

  assert.equal(refs.length, 14);
  assert.equal(refs[13]?.src, referenceImages[13]);
});
