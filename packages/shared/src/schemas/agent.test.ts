import { describe, expect, expectTypeOf, it } from "vitest";

import {
  AGENT_RUN_STATUSES,
  type AgentRunStatus,
  type AgentRunTerminalStatus,
  MAX_AGENT_COMPOSER_REFERENCES,
  agentComposerContentSchema,
  agentConfirmationDecisionSchema,
  agentConfirmationRequestEventSchema,
  agentMediaResultEventSchema,
  agentMessageSegmentSchema,
  agentRunStatusSchema,
  agentToolStatusEventSchema,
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
      "waiting_for_confirmation",
    ]);
    expect(agentRunStatusSchema.options).toEqual(AGENT_RUN_STATUSES);
    expect(agentRunStatusSchema.safeParse("queued").success).toBe(false);
  });
});

describe("agent event schemas", () => {
  it("validates ordered composer content with a request-wide reference limit", () => {
    expect(
      agentComposerContentSchema.parse([
        { type: "text", content: "Use " },
        {
          type: "references",
          items: [
            {
              id: " product ",
              url: " https://cdn.berryon.art/product.webp ",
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
      },
    });

    expect(action).toMatchObject({
      action: { errorCode: "ACTIVE_GENERATION_LIMIT_REACHED", errorDetails: { limit: 2 } },
    });
    expect(event.payload).toMatchObject({
      errorCode: "ACTIVE_GENERATION_LIMIT_REACHED",
      errorDetails: { activeCount: 2 },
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

  it("accepts confirmation request events with pending tool execution metadata", () => {
    const parsed = agentConfirmationRequestEventSchema.parse({
      ...baseEvent,
      type: "confirmation_request",
      payload: {
        confirmationId: "3b13f7a0-cf08-4f71-9319-6d34da66c63d",
        status: "pending",
        toolCallId: "toolu_delete",
        toolName: "delete_shape",
        toolInput: { shapeId: "shape:danger" },
        title: "Confirm delete",
        message: "Delete shape shape:danger?",
        destructive: true,
      },
    });

    expect(parsed.type).toBe("confirmation_request");
    expect(parsed.payload.status).toBe("pending");
    expect(parsed.payload.toolName).toBe("delete_shape");
  });

  it("accepts exact and bounded credit estimate metadata on confirmation events", () => {
    const exact = agentConfirmationRequestEventSchema.parse({
      ...baseEvent,
      id: "event-exact-cost",
      type: "confirmation_request",
      payload: {
        confirmationId: "3b13f7a0-cf08-4f71-9319-6d34da66c63d",
        status: "pending",
        toolName: "generate_video",
        message: "Generate this video?",
        generationOverrides: {
          imageModelId: "nano-banana-2",
          videoModelId: "kling-v3-pro",
          imageModelIds: ["gpt-image-2", "midjourney-v8.2"],
          videoModelIds: ["seedance-2.0", "kling-v3-pro"],
        },
        estimatedCredits: 90,
        costEstimateKind: "exact",
      },
    });
    expect(exact.type).toBe("confirmation_request");
    expect(exact.payload.estimatedCredits).toBe(90);
    expect(exact.payload.costEstimateKind).toBe("exact");
    expect(exact.payload.generationOverrides?.imageModelIds).toEqual([
      "gpt-image-2",
      "midjourney-v8.2",
    ]);

    const bounded = agentConfirmationRequestEventSchema.parse({
      ...baseEvent,
      id: "event-bounded-cost",
      type: "confirmation_request",
      payload: {
        confirmationId: "3b13f7a0-cf08-4f71-9319-6d34da66c63d",
        status: "pending",
        toolName: "generate_image",
        message: "Generate these images?",
        estimatedCreditsRange: { min: 8, max: 48 },
        costEstimateKind: "bounded",
      },
    });
    expect(bounded.type).toBe("confirmation_request");
    expect(bounded.payload.estimatedCreditsRange).toEqual({ min: 8, max: 48 });
    expect(bounded.payload.costEstimateKind).toBe("bounded");
  });

  it("validates confirmation decision request bodies", () => {
    expect(
      agentConfirmationDecisionSchema.parse({
        confirmationId: "3b13f7a0-cf08-4f71-9319-6d34da66c63d",
      }),
    ).toEqual({ confirmationId: "3b13f7a0-cf08-4f71-9319-6d34da66c63d" });
    expect(() => agentConfirmationDecisionSchema.parse({ confirmationId: "not-a-uuid" })).toThrow();
  });
});
