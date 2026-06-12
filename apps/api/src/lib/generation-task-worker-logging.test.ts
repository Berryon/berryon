import { describe, expect, it } from "vitest";
import { buildImageGenerationProviderRequestLog } from "./generation-task-worker-logging";

describe("generation task worker logging", () => {
  it("prints the exact prompt, references, and moodboard snapshot for image generation", () => {
    const payload = buildImageGenerationProviderRequestLog(
      {
        id: "task-1",
        projectId: "project-1",
        userId: "user-1",
        status: "running",
        type: "image_generate",
        provider: "apimart",
        providerModel: "nano-banana-2",
        providerTaskId: null,
        creditsReserved: 12,
        requestPayload: {},
        attemptCount: 1,
      },
      {
        operation: "generate",
        metadata: {
          moodboard: {
            id: "00000000-0000-4000-8000-000000000001",
            name: "蒙眬风",
            styleSummary: "",
            sourceReferenceImages: ["https://img.berryon.art/mood.png"],
            appliedReferenceImages: ["https://img.berryon.art/mood.png"],
            truncated: false,
          },
        },
        payload: {
          projectId: "00000000-0000-4000-8000-000000000002",
          prompt: "Breathtaking landscape photography",
          model: "nano-banana-2",
          aspectRatio: "16:9",
          imageSize: "1K",
          numberOfImages: 1,
          referenceImages: ["https://img.berryon.art/mood.png", "data:image/png;base64,abcdef"],
        },
      },
    );

    expect(payload).toMatchObject({
      taskId: "task-1",
      provider: "apimart",
      providerModel: "nano-banana-2",
      prompt: "Breathtaking landscape photography",
      referenceImageCount: 2,
      referenceImages: [
        "https://img.berryon.art/mood.png",
        { index: 1, type: "image/png", length: 28 },
      ],
      moodboard: {
        name: "蒙眬风",
        appliedReferenceImages: ["https://img.berryon.art/mood.png"],
      },
    });
  });
});
