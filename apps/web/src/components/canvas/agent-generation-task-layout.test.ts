import assert from "node:assert/strict";
import test from "node:test";
import {
  getAgentTaskFallbackAspectRatio,
  getAgentTaskResultAspectRatio,
  getAgentTaskResultGridClass,
  getAgentTaskResultTileClass,
} from "./agent-generation-task-layout";

const IMAGE_RESULT = {
  mediaId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  url: "https://cdn.berryon.art/result.webp",
  mediaType: "image" as const,
};

test("agent task result layout uses output dimensions before task fallback ratio", () => {
  assert.equal(
    getAgentTaskResultAspectRatio(
      { ...IMAGE_RESULT, width: 864, height: 1536 },
      { aspectRatio: "1:1", mediaType: "image" },
    ),
    "864 / 1536",
  );

  assert.equal(
    getAgentTaskResultAspectRatio(IMAGE_RESULT, { aspectRatio: "16:9", mediaType: "image" }),
    "16 / 9",
  );
});

test("agent task result layout falls back safely for unknown ratios", () => {
  assert.equal(
    getAgentTaskFallbackAspectRatio({ aspectRatio: "auto", mediaType: "image" }),
    "1 / 1",
  );
  assert.equal(
    getAgentTaskFallbackAspectRatio({ aspectRatio: undefined, mediaType: "video" }),
    "16 / 9",
  );
});

test("agent task result layout keeps multi-output tasks in one grouped card", () => {
  assert.equal(getAgentTaskResultGridClass(1), "space-y-2");
  assert.equal(getAgentTaskResultGridClass(4), "grid grid-cols-2 gap-2");
  assert.equal(getAgentTaskResultTileClass(3, 0), "col-span-2");
  assert.equal(getAgentTaskResultTileClass(3, 1), "");
});
