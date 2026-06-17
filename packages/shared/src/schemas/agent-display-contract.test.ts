import { describe, expect, it } from "vitest";

import { agentEventSchema, agentMessageSegmentSchema } from "./agent";
import {
  agentDisplayEventFixtures,
  agentDisplayMessageFixtures,
  agentDisplaySunscreenFixtureUrl,
} from "./agent-display-fixtures";

describe("agent display contract fixtures", () => {
  it("keeps every message fixture schema-valid", () => {
    const fixtures = Object.values(agentDisplayMessageFixtures);

    expect(fixtures.length).toBeGreaterThan(0);
    for (const segments of fixtures) {
      expect(segments.length).toBeGreaterThan(0);
      for (const segment of segments) {
        expect(() => agentMessageSegmentSchema.parse(segment)).not.toThrow();
      }
    }
  });

  it("keeps every event fixture schema-valid", () => {
    const fixtures = [
      agentDisplayEventFixtures.confirmationRequest,
      agentDisplayEventFixtures.rawToolCall,
      agentDisplayEventFixtures.generationToolStatus,
      agentDisplayEventFixtures.mediaResult,
      ...agentDisplayEventFixtures.repeatedCanvasActions,
    ];

    expect(fixtures.length).toBeGreaterThan(0);
    for (const event of fixtures) {
      expect(() => agentEventSchema.parse(event)).not.toThrow();
    }
  });

  it("models generated media as message-owned generation task segments", () => {
    const imageTask = agentDisplayMessageFixtures.imageGenerationSucceeded.find(
      (segment) => segment.type === "generation_task",
    );

    expect(imageTask).toMatchObject({
      type: "generation_task",
      mediaType: "image",
      status: "succeeded",
    });
    expect(imageTask?.results).toHaveLength(1);
    expect(imageTask?.results?.[0]).toMatchObject({ width: 1200, height: 900 });
  });

  it("models batch generated media as one message-owned task segment", () => {
    const batchTask = agentDisplayMessageFixtures.imageGenerationBatchSucceeded.find(
      (segment) => segment.type === "generation_task",
    );

    expect(batchTask).toMatchObject({
      type: "generation_task",
      mediaType: "image",
      status: "succeeded",
    });
    expect(batchTask?.results).toHaveLength(3);
    expect(
      batchTask?.results?.every((result) => result.width === 1200 && result.height === 900),
    ).toBe(true);
  });

  it("models generation submission errors as assistant action segments", () => {
    expect(agentDisplayMessageFixtures.generationSubmissionError).toContainEqual({
      type: "action",
      action: {
        type: "generate_image",
        label: "生成图片",
        status: "error",
        error: "generation queue unavailable",
      },
    });
  });

  it("uses local stable media URLs for visual eval fixtures", () => {
    const imageTask = agentDisplayMessageFixtures.imageGenerationSucceeded.find(
      (segment) => segment.type === "generation_task",
    );

    expect(agentDisplaySunscreenFixtureUrl).toMatch(/^data:image\/svg\+xml,/);
    expect(imageTask?.results?.[0]?.url).toBe(agentDisplaySunscreenFixtureUrl);
    expect(agentDisplayEventFixtures.mediaResult.payload.url).toBe(agentDisplaySunscreenFixtureUrl);
  });

  it("models repeated canvas actions as runtime events", () => {
    expect(agentDisplayEventFixtures.repeatedCanvasActions).toHaveLength(3);
    expect(
      agentDisplayEventFixtures.repeatedCanvasActions.every(
        (event) => event.type === "canvas_change" && event.payload.action === "arrange",
      ),
    ).toBe(true);
  });
});
