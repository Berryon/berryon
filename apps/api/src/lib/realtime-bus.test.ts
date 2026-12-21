import { describe, expect, it } from "vitest";
import {
  publishRealtimeEvent,
  type RealtimeEvent,
  subscribeProjectEvents,
  subscribeUserEvents,
} from "./realtime-bus";

describe("realtime-bus user-scoped projectless channel", () => {
  it("routes generation_task_user events exclusively to the owning user subscriber", () => {
    const aliceEvents: RealtimeEvent[] = [];
    const bobEvents: RealtimeEvent[] = [];
    const projectEvents: RealtimeEvent[] = [];

    const unsubAlice = subscribeUserEvents("user-alice", (event) => aliceEvents.push(event));
    const unsubBob = subscribeUserEvents("user-bob", (event) => bobEvents.push(event));
    const unsubProject = subscribeProjectEvents("proj-1", (event) => projectEvents.push(event));

    try {
      publishRealtimeEvent(
        {
          kind: "generation_task_user",
          userId: "user-alice",
          taskId: "task-123",
          status: "succeeded",
        },
        { crossProcess: false },
      );

      expect(aliceEvents).toEqual([
        {
          kind: "generation_task_user",
          userId: "user-alice",
          taskId: "task-123",
          status: "succeeded",
        },
      ]);
      expect(bobEvents).toEqual([]);
      expect(projectEvents).toEqual([]);
    } finally {
      unsubAlice();
      unsubBob();
      unsubProject();
    }
  });
});
