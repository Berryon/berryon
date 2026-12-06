import { describe, expect, it } from "vitest";
import { extractImageTaskPayload, taskPayloadForDisplay } from "./generation-task-payload";

describe("extractImageTaskPayload", () => {
  it("retains the originating shape when a layer task includes its billing terms", () => {
    const agent = {
      runId: "00000000-0000-4000-8000-000000000003",
      toolCallId: "split",
      toolName: "decompose_image",
      sourceShapeId: "shape:poster",
    };
    const tagged = extractImageTaskPayload({
      operation: "decompose",
      metadata: { agent, layerizeBilling: { complimentary: true, userChargeCap: 0 } },
      payload: { imageUrl: "https://img.berryon.ai/source.png", model: "seedream-5-pro" },
    });
    expect(tagged.metadata?.agent).toEqual(agent);
    expect(tagged.metadata?.layerizeBilling?.complimentary).toBe(true);
  });

  it("preserves revision lineage independently of optional artifact description", () => {
    const artifact = {
      editBaseUrl: "https://img.berryon.ai/base.png",
      supersedesShapeIds: ["shape:original"],
    };
    const tagged = extractImageTaskPayload({
      operation: "generate",
      metadata: { agentArtifact: artifact },
      payload: {
        projectId: "00000000-0000-4000-8000-000000000002",
        prompt: "Edit this room",
        model: "gpt-image-2",
        aspectRatio: "4:3",
        imageSize: "1K",
        numberOfImages: 1,
      },
    });
    expect(tagged.metadata?.agentArtifact).toEqual(artifact);
  });

  it("preserves tagged generation metadata", () => {
    const tagged = extractImageTaskPayload({
      operation: "generate",
      inputPreparation: "media-v1",
      metadata: {
        agent: {
          runId: "00000000-0000-4000-8000-000000000003",
          toolCallId: "toolu_generate",
          toolName: "generate_image",
        },
        agentArtifact: {
          intent: "refined final render",
          supersedesShapeIds: ["shape:initial"],
        },
        moodboard: {
          id: "00000000-0000-4000-8000-000000000001",
          name: "Editorial Glass",
          styleSummary: "Soft daylight, reflective glass.",
          sourceReferenceImages: ["https://img.berryon.ai/source.png"],
          appliedReferenceImages: ["https://img.berryon.ai/source.png"],
          truncated: false,
        },
      },
      payload: {
        projectId: "00000000-0000-4000-8000-000000000002",
        prompt: "A perfume bottle",
        model: "gpt-image-2",
        aspectRatio: "1:1",
        imageSize: "1K",
        numberOfImages: 1,
      },
    });

    expect(tagged.operation).toBe("generate");
    if (tagged.operation !== "generate") {
      throw new Error("Expected tagged generate payload");
    }
    expect(tagged.inputPreparation).toBe("media-v1");
    expect(tagged.metadata?.moodboard?.name).toBe("Editorial Glass");
    expect(tagged.metadata?.moodboard?.appliedReferenceImages).toEqual([
      "https://img.berryon.ai/source.png",
    ]);
    expect(tagged.metadata?.agent).toEqual({
      runId: "00000000-0000-4000-8000-000000000003",
      toolCallId: "toolu_generate",
      toolName: "generate_image",
    });
    expect(tagged.metadata?.agentArtifact).toEqual({
      intent: "refined final render",
      supersedesShapeIds: ["shape:initial"],
    });
  });

  it("preserves expand input preparation", () => {
    expect(
      extractImageTaskPayload({
        operation: "expand",
        inputPreparation: "media-v1",
        payload: {
          imageData: "https://img.berryon.ai/source.png",
          sourceWidth: 1000,
          sourceHeight: 800,
          targetWidth: 1400,
          targetHeight: 1000,
          offsetX: 200,
          offsetY: 100,
        },
      }),
    ).toMatchObject({ operation: "expand", inputPreparation: "media-v1" });
  });
});

it.each(["generate", "video_generate"])("uses the display prompt in %s history", (operation) => {
  const payload = { prompt: "Scene plus renderer instructions" };
  const task = { operation, payload, metadata: { displayPrompt: "Scene" } };
  expect(taskPayloadForDisplay(task)).toEqual({ ...task, payload: { prompt: "Scene" } });
  expect(task.payload.prompt).toBe("Scene plus renderer instructions");
  expect(taskPayloadForDisplay({ operation, payload })).toEqual({ operation, payload });
});
