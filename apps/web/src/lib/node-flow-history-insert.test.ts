import assert from "node:assert/strict";
import test from "node:test";
import type { GenerationTaskSummary } from "@repo/shared";
import { formatHistoryDateTime, getHistoryVideoDuration } from "./node-flow-history-insert.ts";

const task = (type: string, requestPayload: unknown) =>
  ({ type, requestPayload }) as unknown as GenerationTaskSummary;

test("a video task reports its requested duration; images and bad payloads report none", () => {
  assert.equal(getHistoryVideoDuration(task("video_generate", { duration: 8 })), 8);
  assert.equal(getHistoryVideoDuration(task("video_generate", { duration: "8" })), null);
  assert.equal(getHistoryVideoDuration(task("video_generate", { duration: 0 })), null);
  assert.equal(getHistoryVideoDuration(task("video_generate", null)), null);
  assert.equal(getHistoryVideoDuration(task("image_generate", { duration: 8 })), null);
});

test("creation time is localised and tolerant of bad input", () => {
  const iso = "2026-12-14T10:30:00.000Z";
  assert.ok(formatHistoryDateTime(iso, "en").includes("2026"));
  assert.notEqual(formatHistoryDateTime(iso, "en"), formatHistoryDateTime(iso, "zh-CN"));
  assert.equal(formatHistoryDateTime("not a date", "en"), "");
});
