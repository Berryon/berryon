import { expect, it } from "vitest";
import { assertProviderRequest } from "./generation-provider-validation";
import type { SubmitGenerationRequest } from "./generation-task-pricing";
import { prepareStoredGenerationTaskSubmission } from "./generation-task-resubmission";

it("checks provider-specific limits against the route selected for this request", () => {
  const image: SubmitGenerationRequest = {
    type: "image_generate",
    request: {
      model: "seedream-4.5",
      prompt: "A studio portrait",
      imageSize: "2K",
      aspectRatio: "1:1",
      numberOfImages: 2,
    },
  };
  const video: SubmitGenerationRequest = {
    type: "video_generate",
    request: { model: "minimax-h3", prompt: "Rain on a window", aspectRatio: "16:9", duration: 4 },
  };
  expect(() => assertProviderRequest(image, "apimart")).toThrow(
    expect.objectContaining({ status: 400, code: "INVALID_IMAGE_PARAMETERS" }),
  );
  expect(() => assertProviderRequest(image, "fal")).not.toThrow();
  expect(() => assertProviderRequest(video, "fal")).toThrow(
    expect.objectContaining({ status: 400, code: "INVALID_VIDEO_PARAMETERS" }),
  );
  expect(() => assertProviderRequest(video, "apimart")).not.toThrow();
});

it("checks a stored request against the retry provider before reuse", async () => {
  const task = {
    type: "video_generate" as const,
    providerModel: "minimax-h3",
    requestPayload: {
      operation: "video_generate",
      payload: {
        model: "minimax-h3",
        prompt: "Rain on a window",
        duration: 4,
        aspectRatio: "16:9",
      },
    },
  };
  const aiService = { canExecuteModel: () => true, canExecuteProvider: () => true };
  await expect(
    prepareStoredGenerationTaskSubmission({ task, aiService, providerOverride: "fal" }),
  ).rejects.toMatchObject({ status: 400, code: "INVALID_VIDEO_PARAMETERS" });
  await expect(
    prepareStoredGenerationTaskSubmission({ task, aiService, providerOverride: "apimart" }),
  ).resolves.toMatchObject({ provider: "apimart" });
});
