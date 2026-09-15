import { describe, expect, expectTypeOf, it } from "vitest";

import {
  AGENT_RUN_STATUSES,
  type AgentRunStatus,
  type AgentRunTerminalStatus,
  agentComposerContentSchema,
  agentMediaResultEventSchema,
  agentMessageSegmentSchema,
  agentRunDoneSchema,
  agentRunStatusSchema,
  agentToolStatusEventSchema,
  committedConstraintsSchema,
  MAX_AGENT_COMPOSER_REFERENCES,
} from "./agent";

const baseEvent = {
  id: "event-1",
  runId: "run-1",
  createdAt: "2026-05-29T10:00:00.000Z",
};

describe("agent run status schema", () => {
  it("excludes running from terminal Agent Run statuses", () => {
    expectTypeOf<AgentRunTerminalStatus>().toEqualTypeOf<Exclude<AgentRunStatus, "running">>();
  });

  it("preserves the exact persisted Agent Run status values", () => {
    expect(AGENT_RUN_STATUSES).toEqual([
      "running",
      "completed",
      "failed",
      "cancelled",
      "limit_reached",
      "blocked",
    ]);
    expect(agentRunStatusSchema.options).toEqual(AGENT_RUN_STATUSES);
    expect(agentRunStatusSchema.safeParse("queued").success).toBe(false);
  });
  it("validates terminal results and requires a structured paywall reason", () => {
    const runId = "00000000-0000-4000-8000-000000000001";
    expect(agentRunDoneSchema.safeParse({ runId, status: "running" }).success).toBe(false);
    expect(agentRunDoneSchema.safeParse({ runId, status: "blocked" }).success).toBe(false);
    expect(
      agentRunDoneSchema.safeParse({
        runId,
        status: "blocked",
        reason: {
          code: "SUBSCRIPTION_REQUIRED",
          modelId: "midjourney-v8.2",
          requiredTier: "pro",
        },
      }).success,
    ).toBe(true);
  });
});

describe("agent event schemas", () => {
  it("requires bounded non-empty committed constraints", () => {
    expect(
      committedConstraintsSchema.parse({
        preserve: [" cobalt blue "],
        avoid: [" pastel pink "],
      }),
    ).toEqual({ preserve: ["cobalt blue"], avoid: ["pastel pink"] });
    expect(committedConstraintsSchema.safeParse({ preserve: [], avoid: [] }).success).toBe(false);
  });

  it("validates ordered composer content with a request-wide reference limit", () => {
    expect(
      agentComposerContentSchema.parse([
        { type: "text", content: "Use " },
        {
          type: "references",
          items: [
            {
              id: " product ",
              url: "https://cdn.berryon.art/product.webp",
              label: " Product ",
            },
          ],
        },
        { type: "text", content: " as the subject." },
      ]),
    ).toEqual([
      { type: "text", content: "Use " },
      {
        type: "references",
        items: [
          {
            id: "product",
            url: "https://cdn.berryon.art/product.webp",
            label: "Product",
          },
        ],
      },
      { type: "text", content: " as the subject." },
    ]);

    const tooManyReferences = Array.from(
      { length: MAX_AGENT_COMPOSER_REFERENCES + 1 },
      (_, index) => ({
        type: "references" as const,
        items: [
          {
            id: `reference-${index}`,
            url: `https://cdn.berryon.art/reference-${index}.webp`,
            label: `Reference ${index}`,
          },
        ],
      }),
    );
    expect(agentComposerContentSchema.safeParse(tooManyReferences).success).toBe(false);
  });

  it("accepts user message reference segments for persisted context chips", () => {
    const parsed = agentMessageSegmentSchema.parse({
      type: "references",
      items: [
        {
          id: "attached:1",
          source: "attached",
          mediaType: "image",
          url: "https://cdn.berryon.art/reference.webp",
          label: "Reference 1",
        },
        {
          id: "shape:selected",
          source: "selected_shape",
          mediaType: "image",
          shapeId: "shape:selected",
          url: "https://cdn.berryon.art/selected.webp",
          label: "Selected image",
        },
      ],
    });

    expect(parsed.type).toBe("references");
    if (parsed.type === "references") {
      expect(parsed.items).toHaveLength(2);
      expect(parsed.items[1].shapeId).toBe("shape:selected");
    }
  });

  it("preserves structured Agent errors for message-owned retry UI", () => {
    expect(
      agentMessageSegmentSchema.parse({
        type: "error",
        message: "这次没有完成，请重试。",
        code: "AGENT_PROTOCOL_VIOLATION",
        retryable: true,
      }),
    ).toEqual({
      type: "error",
      message: "这次没有完成，请重试。",
      code: "AGENT_PROTOCOL_VIOLATION",
      retryable: true,
    });
  });

  it("validates immutable Brand Kit application message segments", () => {
    expect(
      agentMessageSegmentSchema.parse({
        type: "brand_kit",
        status: "applied",
        brandKitId: "4fc8aca8-ab95-4f31-a2f3-af049cb7666d",
        brandNameAtGeneration: "Nova Labs",
      }),
    ).toEqual({
      type: "brand_kit",
      status: "applied",
      brandKitId: "4fc8aca8-ab95-4f31-a2f3-af049cb7666d",
      brandNameAtGeneration: "Nova Labs",
    });
    expect(() =>
      agentMessageSegmentSchema.parse({
        type: "brand_kit",
        status: "applied",
        brandKitId: "not-a-uuid",
        brandNameAtGeneration: "Nova Labs",
      }),
    ).toThrow();
  });

  it("accepts media result events for generated image cards", () => {
    const parsed = agentMediaResultEventSchema.parse({
      ...baseEvent,
      type: "media_result",
      payload: {
        mediaType: "image",
        url: "https://cdn.berryon.art/generated.webp",
        taskId: "task-1",
        mediaId: "media-1",
        prompt: "Minimal coffee brand logo",
        model: "nano-banana-2",
        width: 1024,
        height: 1024,
      },
    });

    expect(parsed.type).toBe("media_result");
    expect(parsed.payload.mediaType).toBe("image");
  });

  it("preserves structured generation submission errors for localized clients", () => {
    const action = agentMessageSegmentSchema.parse({
      type: "action",
      action: {
        type: "generate_image",
        label: "Image generation",
        status: "error",
        error: "Fallback server message",
        errorCode: "ACTIVE_GENERATION_LIMIT_REACHED",
        errorDetails: { limit: 2, activeCount: 2, upgradeAvailable: true },
      },
    });
    const event = agentToolStatusEventSchema.parse({
      ...baseEvent,
      type: "tool_status",
      payload: {
        toolName: "generate_image",
        status: "error",
        error: "Fallback server message",
        errorCode: "ACTIVE_GENERATION_LIMIT_REACHED",
        errorDetails: { limit: 2, activeCount: 2, upgradeAvailable: true },
        resultSummary: { shapeCount: 1 },
      },
    });

    expect(action).toMatchObject({
      action: { errorCode: "ACTIVE_GENERATION_LIMIT_REACHED", errorDetails: { limit: 2 } },
    });
    expect(event.payload).toMatchObject({
      errorCode: "ACTIVE_GENERATION_LIMIT_REACHED",
      errorDetails: { activeCount: 2 },
      resultSummary: { shapeCount: 1 },
    });
  });

  it("rejects invalid event payloads by event type", () => {
    expect(() =>
      agentMediaResultEventSchema.parse({
        ...baseEvent,
        type: "media_result",
        payload: {
          mediaType: "audio",
          url: "https://cdn.berryon.art/generated.mp3",
        },
      }),
    ).toThrow();

    expect(() =>
      agentToolStatusEventSchema.parse({
        ...baseEvent,
        type: "tool_status",
        payload: {
          toolName: "generate_image",
          status: "finished",
        },
      }),
    ).toThrow();
  });
});
