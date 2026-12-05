import { describe, expect, it, vi } from "vitest";
import type { PreparedAttempt, WorkflowTaskRecord } from "../../workflow/contracts";
import { APIMART_VIDEO_GENERATIONS_ENDPOINT, createApimartVideosProviderAdapter } from "./videos";

const ATTEMPT: PreparedAttempt = {
  attemptId: "00000000-0000-4000-8000-000000000202",
  attemptNumber: 1,
  submissionKey: "submission-key",
  providerEndpoint: APIMART_VIDEO_GENERATIONS_ENDPOINT,
  inputFingerprint: "a".repeat(64),
  providerRequestId: "apimart/task/1",
  providerDeadlineAt: "2099-01-01T00:00:00.000Z",
  pollCount: 0,
};

function task(payload: Record<string, unknown>): WorkflowTaskRecord {
  return {
    taskId: "00000000-0000-4000-8000-000000000201",
    status: "running",
    provider: "apimart",
    providerModel: "magi-2",
    requestPayload: {
      operation: "video_generate",
      payload: {
        prompt: "a paper boat crossing a moonlit lake",
        model: "magi-2",
        aspectRatio: "16:9",
        duration: 5,
        ...payload,
      },
    },
    stateVersion: 1,
    cancellationRequestedAt: null,
  };
}

describe("APIMart MAGI-2 video submission", () => {
  it("submits reference mode and rejects 21:9 image-to-video", async () => {
    const fetchMock = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>(
      async () => Response.json({ data: [{ task_id: "magi-task" }] }),
    );
    const adapter = createApimartVideosProviderAdapter({ apiKey: "secret", fetchImpl: fetchMock });
    const image = "https://img.example/ref.png";
    const clip = "https://img.example/move.mp4";
    await expect(
      adapter.submit({
        task: task({
          videoInputMode: "reference",
          aspectRatio: "21:9",
          referenceImages: [image],
          referenceVideos: [clip],
          referenceVideoSeconds: [6],
          generateAudio: false,
        }),
        attempt: ATTEMPT,
      }),
    ).resolves.toMatchObject({ kind: "accepted", providerRequestId: "magi-task" });
    expect(JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body))).toEqual({
      model: "magi-2",
      prompt: "a paper boat crossing a moonlit lake",
      duration: 5,
      resolution: "1080p",
      generate_audio: false,
      aspect_ratio: "21:9",
      omni_reference_task_type: "reference",
      image_urls: [image],
      video_urls: [clip],
    });
    await expect(
      adapter.submit({
        task: task({
          aspectRatio: "21:9",
          videoInputMode: "first-frame",
          startImage: image,
        }),
        attempt: ATTEMPT,
      }),
    ).rejects.toThrow(/21:9/);
  });
});
