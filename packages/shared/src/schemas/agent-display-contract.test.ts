import { describe, expect, it } from "vitest";

import { agentEventSchema, agentMessageSegmentSchema } from "./agent";
import { agentDisplayEventFixtures, agentDisplayMessageFixtures } from "./agent-display-fixtures";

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
