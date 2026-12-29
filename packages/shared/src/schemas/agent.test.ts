import { describe, expect, expectTypeOf, it } from "vitest";

import {
  AGENT_RUN_STATUSES,
  type AgentRunStatus,
  type AgentRunTerminalStatus,
  agentComposerContentSchema,
  agentEventSchema,
  agentMediaResultEventSchema,
  agentMessageGenerationTaskSegmentSchema,
  agentMessageSegmentSchema,
  agentRunDoneSchema,
  agentRunStatusSchema,
  agentSteeringAppliedSchema,
  agentSteerRequestSchema,
  agentToolStatusEventSchema,
  committedConstraintsSchema,
  MAX_AGENT_COMPOSER_REFERENCES,
} from "./agent";
import { agentQuestionPromptSchema, validateAgentQuestionAnswer } from "./agent-question";

const baseEvent = {
  id: "event-1",
  runId: "run-1",
  createdAt: "2026-05-29T10:00:00.000Z",
};

it("validates question answers against the offered choices and normalizes multiselect receipts", () => {
  const question = { kind: "multiple" as const, prompt: "Formats?", options: ["PNG", "JPEG"] };
  expect(validateAgentQuestionAnswer(question, ["JPEG", "PNG"])).toEqual(["PNG", "JPEG"]);
  for (const invalid of [["PNG", "PNG"], ["SVG"], [], "PNG"]) {
    expect(validateAgentQuestionAnswer(question, invalid)).toBeNull();
  }
  expect(
    agentQuestionPromptSchema.safeParse({ ...question, options: ["PNG", "PNG"] }).success,
  ).toBe(false);
  expect(validateAgentQuestionAnswer({ kind: "text", prompt: "Name?" }, "  Indigo  ")).toBe(
    "Indigo",
  );
});

describe("agent run status schema", () => {
  it("excludes running from terminal Agent Run statuses", () => {
    expectTypeOf<AgentRunTerminalStatus>().toEqualTypeOf<
      Exclude<AgentRunStatus, "running" | "awaiting_input">
    >();
  });

  it("preserves the exact persisted Agent Run status values", () => {
    expect(AGENT_RUN_STATUSES).toEqual([
      "running",
      "awaiting_input",
      "completed",
      "failed",
      "cancelled",
      "limit_reached",
      "blocked",
    ]);
    expect(agentRunStatusSchema.options).toEqual(AGENT_RUN_STATUSES);
    expect(agentRunStatusSchema.safeParse("queued").success).toBe(false);
  });
  it("validates terminal results and requires a structured balance reason", () => {
    const runId = "00000000-0000-4000-8000-000000000001";
    expect(agentRunDoneSchema.safeParse({ runId, status: "running" }).success).toBe(false);
    expect(agentRunDoneSchema.safeParse({ runId, status: "awaiting_input" }).success).toBe(false);
    expect(agentRunDoneSchema.safeParse({ runId, status: "blocked" }).success).toBe(false);
    expect(
      agentRunDoneSchema.safeParse({
        runId,
        status: "blocked",
        reason: {
          code: "INSUFFICIENT_BALANCE",
          requiredMicroUsd: 1_500_000,
          balanceMicroUsd: 250_000,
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
              url: "https://cdn.berryon.ai/product.webp",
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
            url: "https://cdn.berryon.ai/product.webp",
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
            url: `https://cdn.berryon.ai/reference-${index}.webp`,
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
          url: "https://cdn.berryon.ai/reference.webp",
          label: "Reference 1",
        },
        {
          id: "shape:selected",
          source: "selected_shape",
          mediaType: "image",
          shapeId: "shape:selected",
          url: "https://cdn.berryon.ai/selected.webp",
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
        url: "https://cdn.berryon.ai/generated.webp",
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
          url: "https://cdn.berryon.ai/generated.mp3",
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

describe("same-run steering contracts", () => {
  const id = "00000000-0000-4000-8000-000000000001";
  it("validates durable input references and identifiers", () => {
    const body = {
      projectId: id,
      runId: id,
      clientSubmissionId: id,
      content: [{ type: "text", content: "Make it blue" }],
      canvasContext: {
        shapes: [],
        selectedShapeIds: [],
        viewportBounds: { x: 0, y: 0, w: 100, h: 100 },
      },
    };
    expect(agentSteerRequestSchema.safeParse(body).success).toBe(true);
    expect(agentSteerRequestSchema.safeParse({ ...body, runId: "other" }).success).toBe(false);
    expect(
      agentSteerRequestSchema.safeParse({
        ...body,
        content: [
          {
            type: "references",
            items: [{ id: "image", label: "Image", url: "data:image/png;base64,abc" }],
          },
        ],
      }).success,
    ).toBe(false);
  });
  it("requires the exact applied message for SSE history hydration", () => {
    const payload = {
      inputId: id,
      clientSubmissionId: id,
      userMessageId: id,
      stepIndex: 0,
      content: [{ type: "text", content: "Make it blue" }],
      createdAt: "2026-11-10T00:00:00.000Z",
    };
    expect(agentSteeringAppliedSchema.safeParse(payload).success).toBe(true);
    expect(agentSteeringAppliedSchema.safeParse({ ...payload, stepIndex: -1 }).success).toBe(false);
    expect(agentSteeringAppliedSchema.safeParse({ ...payload, content: undefined }).success).toBe(
      false,
    );
    expect(
      agentEventSchema.safeParse({ ...baseEvent, type: "steering_applied", payload }).success,
    ).toBe(true);
  });
});

describe("agent message generation_task segment", () => {
  it("supports optional errorCode alongside legacy failed segments", () => {
    const withErrorCode = agentMessageGenerationTaskSegmentSchema.parse({
      type: "generation_task",
      taskId: "task-1",
      mediaType: "image",
      status: "failed",
      error: "errors.provider.contentPolicy",
      errorCode: "PROVIDER_CONTENT_POLICY",
    });
    expect(withErrorCode.errorCode).toBe("PROVIDER_CONTENT_POLICY");

    const legacyWithoutErrorCode = agentMessageSegmentSchema.parse({
      type: "generation_task",
      taskId: "task-2",
      mediaType: "video",
      status: "failed",
      error: "legacy error",
    });
    expect(
      legacyWithoutErrorCode.type === "generation_task" ? legacyWithoutErrorCode.errorCode : null,
    ).toBeUndefined();
  });
});

it("preserves film audio proposals in the event log", () => {
  const payload = {
    _type: "request_film_audio",
    runId: crypto.randomUUID(),
    projectId: crypto.randomUUID(),
    toolCallId: "score",
    expectedRevision: "initial",
    lines: [],
    music: { description: "warm piano", durationSeconds: 30, instrumental: true },
  };
  const event = { ...baseEvent, runId: payload.runId, type: "flow_proposal", payload };
  expect(agentEventSchema.parse(event)).toEqual(event);
});
