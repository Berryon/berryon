import { expect, test } from "vitest";
import { nodeFlowTimelineSchema } from "./node-flow";
import {
  MAX_NODE_FLOW_FILM_COMMENTS,
  nodeFlowFilmCommentSchema,
  nodeFlowFilmLiveSchema,
} from "./node-flow-live";

const comment = { kind: "chat", at: 1.5, name: "Pig", text: "I did call" } as const;

test("a comment needs a moment inside the clip and a known kind", () => {
  expect(nodeFlowFilmCommentSchema.parse(comment)).toEqual(comment);
  for (const patch of [{ at: -1 }, { kind: "ad" }, { text: "x".repeat(61) }, { count: 0 }])
    expect(nodeFlowFilmCommentSchema.safeParse({ ...comment, ...patch }).success).toBe(false);
});

test("text being typed keeps its spaces", () => {
  expect(nodeFlowFilmCommentSchema.parse({ ...comment, text: "I did " }).text).toBe("I did ");
  expect(nodeFlowFilmLiveSchema.parse({ enabled: true, host: "Friar " }).host).toBe("Friar ");
});

test("films without a livestream stay valid, and one shot has a comment limit", () => {
  const film = { shots: [{ nodeId: "a" }], transition: "cut" };
  expect(nodeFlowTimelineSchema.parse(film)).toEqual(film);
  const comments = Array.from({ length: MAX_NODE_FLOW_FILM_COMMENTS + 1 }, () => comment);
  const shots = [{ nodeId: "a", comments }];
  expect(nodeFlowTimelineSchema.safeParse({ ...film, shots }).success).toBe(false);
});
