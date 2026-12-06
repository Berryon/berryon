import assert from "node:assert/strict";
import test from "node:test";
import type { GenerationTaskSummary } from "@repo/shared";
import { i18n, i18nReady } from "@/i18n";
import {
  getGenerationTaskActionKind,
  getGenerationTaskErrorMessage,
  getGenerationTaskStatusKey,
  getGenerationTaskStatusLabel,
  getRecentTaskSummary,
  isGenerationTaskSubmissionUnknown,
} from "./generation-task-panel-utils";

function createTask(id: string, overrides: Partial<GenerationTaskSummary>): GenerationTaskSummary {
  return {
    id,
    projectId: "84ed6214-e383-4b12-93a1-5956bd17b9b5",
    userId: "dev-user-00000000-0000-0000-0000-000000000000",
    type: "image_generate",
    source: "ui",
    status: "queued",
    priority: 0,
    requestPayload: { prompt: `prompt-${id}` },
    provider: "fal",
    providerModel: "nano-banana-2",
    providerTaskId: null,
    providerRequestId: null,
    creditsReserved: 50,
    creditsReservationStatus: "reserved",
    errorCode: null,
    errorMessage: null,
    attemptCount: 0,
    queuePosition: null,
    etaSeconds: null,
    results: null,
    startedAt: null,
    finishedAt: null,
    heartbeatAt: null,
    createdAt: "2026-03-22T15:00:00.000Z",
    updatedAt: "2026-03-22T15:00:00.000Z",
    ...overrides,
  };
}

const policyCopy = {
  contentPolicy: "The model service declined this request.",
  outputPolicy: "The generated result was withheld after platform review.",
};

test("getGenerationTaskActionKind exposes only the phase-2 actions we support", () => {
  assert.equal(getGenerationTaskActionKind("queued"), "cancel");
  assert.equal(getGenerationTaskActionKind("failed"), null);
  assert.equal(getGenerationTaskActionKind("running"), null);
  assert.equal(getGenerationTaskActionKind("succeeded"), null);
  assert.equal(getGenerationTaskActionKind("cancelled"), null);
});

test("recent task summaries prefer explicit outcome details", () => {
  assert.equal(
    getRecentTaskSummary(
      createTask("failed", { status: "failed", errorMessage: "provider timeout" }),
      {
        imageReady: "Image ready on canvas",
        videoReady: "Video ready on canvas",
        cancelled: "Task cancelled",
        ...policyCopy,
      },
    ),
    "Generation failed. Please try again later.",
  );

  assert.equal(
    getRecentTaskSummary(createTask("cancelled", { status: "cancelled" }), {
      imageReady: "Image ready on canvas",
      videoReady: "Video ready on canvas",
      cancelled: "Task cancelled",
      ...policyCopy,
    }),
    "Task cancelled",
  );

  assert.equal(
    getRecentTaskSummary(createTask("done", { status: "succeeded", type: "video_generate" }), {
      imageReady: "Image ready on canvas",
      videoReady: "Video ready on canvas",
      cancelled: "Task cancelled",
      ...policyCopy,
    }),
    "Video ready on canvas",
  );
});

test("generation task errors map domain errorCode to closed copy and never leak raw provider messages", async () => {
  await i18nReady;
  await i18n.loadNamespaces("canvas");
  await i18n.changeLanguage("en");
  const rawBillingVendorMessage =
    "你的请求未通过内容安全审核，请调整提示词或输入素材后重试。（上游收取已审核输入费用、本次仅收输入费不收输出费）";

  assert.equal(
    getGenerationTaskErrorMessage(
      { errorCode: "PROVIDER_CONTENT_POLICY", errorMessage: rawBillingVendorMessage },
      policyCopy,
    ),
    policyCopy.contentPolicy,
  );
  assert.equal(
    getGenerationTaskErrorMessage(
      { errorCode: "provider_failed", errorMessage: rawBillingVendorMessage },
      policyCopy,
    ),
    undefined,
  );
  assert.equal(
    getGenerationTaskErrorMessage(
      { errorCode: "provider_failed", errorMessage: "provider timeout" },
      { ...policyCopy, failed: "Image generation failed" },
    ),
    "Image generation failed",
  );
  assert.equal(
    getGenerationTaskErrorMessage(
      { errorCode: "TIMEOUT", errorMessage: "upstream 504" },
      policyCopy,
    ),
    "The request timed out. Please try again later.",
  );
  assert.equal(
    getGenerationTaskErrorMessage(
      { errorCode: "PROVIDER_TIMEOUT", errorMessage: "upstream 504" },
      policyCopy,
    ),
    "The request timed out. Please try again later.",
  );
  assert.equal(
    getGenerationTaskErrorMessage(
      { errorCode: "output_moderation_unavailable", errorMessage: "internal moderation down" },
      policyCopy,
    ),
    "Generation service is temporarily unavailable. Please try again later.",
  );
  assert.equal(
    getGenerationTaskErrorMessage(
      { errorCode: "GENERATION_OUTPUT_BLOCKED", errorMessage: "raw output verdict" },
      policyCopy,
    ),
    policyCopy.outputPolicy,
  );
  assert.equal(
    getRecentTaskSummary(
      createTask("failed-output", {
        status: "failed",
        errorCode: "GENERATION_OUTPUT_BLOCKED",
      }),
      {
        imageReady: "Image ready on canvas",
        videoReady: "Video ready on canvas",
        cancelled: "Task cancelled",
        ...policyCopy,
      },
    ),
    policyCopy.outputPolicy,
  );
});

test("delivery timeout describes our missed deadline instead of claiming a provider failure", () => {
  assert.equal(
    getGenerationTaskErrorMessage(
      { errorCode: "generation_delivery_timeout", errorMessage: "old provider error" },
      { ...policyCopy, deliveryTimeout: "Delivery timed out; refunded." },
    ),
    "Delivery timed out; refunded.",
  );
  assert.equal(
    getGenerationTaskStatusKey({ status: "running", executionPhase: "materializing" }),
    "rail.taskPhases.materializing",
  );
  assert.equal(
    getGenerationTaskStatusKey({ status: "failed", executionPhase: "waiting_provider" }),
    "rail.taskStatuses.failed",
  );
});

test("status labels stay presentation-safe for the panel", () => {
  assert.equal(getGenerationTaskStatusLabel("awaiting_submission"), "Not generated");
  assert.equal(getGenerationTaskStatusLabel("queued"), "Queued");
  assert.equal(getGenerationTaskStatusLabel("running"), "Running");
  assert.equal(getGenerationTaskStatusLabel("succeeded"), "Done");
  assert.equal(getGenerationTaskStatusLabel("failed"), "Failed");
  assert.equal(getGenerationTaskStatusLabel("cancelled"), "Cancelled");
});

test("submission_unknown is only a running task state", () => {
  assert.equal(
    isGenerationTaskSubmissionUnknown(
      createTask("submission-unknown", {
        status: "running",
        executionPhase: "submission_unknown",
      }),
    ),
    true,
  );
  assert.equal(
    isGenerationTaskSubmissionUnknown(
      createTask("finished", { status: "failed", executionPhase: "submission_unknown" }),
    ),
    false,
  );
});

test("preparation failure reports the cause in the selected canvas language", async () => {
  await i18nReady;
  await i18n.loadNamespaces("canvas");
  for (const [language, expected] of [
    ["en", "Image preparation failed."],
    ["zh-CN", "图片预处理失败。"],
  ]) {
    await i18n.changeLanguage(language);
    assert.equal(
      getGenerationTaskErrorMessage(
        { errorCode: "generation_input_preparation_failed", errorMessage: "private host" },
        policyCopy,
      ),
      expected,
    );
  }
});
