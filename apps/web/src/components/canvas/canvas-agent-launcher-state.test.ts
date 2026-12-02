import assert from "node:assert/strict";
import test from "node:test";
import type { ChatMessage, MessageSegment } from "@/stores/agent-store-types";
import { launcherCopy, summarizeLatestRound } from "./canvas-agent-launcher-state";

type TaskSegment = Extract<MessageSegment, { type: "generation_task" }>;

function task(taskId: string, status: TaskSegment["status"], extra: Partial<TaskSegment> = {}) {
  return { type: "generation_task", taskId, mediaType: "image", status, ...extra } as TaskSegment;
}

function result(mediaType: "image" | "video" = "image") {
  return { mediaId: crypto.randomUUID(), url: "https://cdn.example/a.webp", mediaType };
}

function message(id: string, role: ChatMessage["role"], segments: MessageSegment[]): ChatMessage {
  return { id, role, mode: "agent", segments, timestamp: 0 };
}

test("the latest assistant round reports progress while images are still generating", () => {
  const round = summarizeLatestRound([
    message("old", "assistant", [task("t0", "running")]),
    message("ask", "user", []),
    message("reply", "assistant", [
      task("t1", "succeeded", { results: [result()] }),
      task("t2", "running", { name: " Neon in Motion " }),
      task("t3", "queued", { name: "Cobalt" }),
      task("t4", "failed"),
    ]),
  ]);
  assert.equal(round.messageId, "reply");
  assert.deepEqual([round.pending, round.finished, round.total], [2, 2, 4]);
  assert.equal(round.activeName, "Neon in Motion");
  assert.deepEqual(launcherCopy(round, "working"), {
    key: "launcher.generating",
    name: "Neon in Motion",
    finished: 2,
    total: 4,
  });
});

test("a finished round counts canvas results and names videos as results", () => {
  const images = summarizeLatestRound([
    message("reply", "assistant", [
      task("t1", "succeeded", { results: [result(), result()] }),
      task("t2", "succeeded", { results: [result()] }),
      task("t3", "failed"),
    ]),
  ]);
  assert.deepEqual(images.resultTaskIds, ["t1", "t2"]);
  assert.deepEqual(launcherCopy(images, "done"), { key: "launcher.doneImages", count: 3 });

  const mixed = summarizeLatestRound([
    message("reply", "assistant", [
      task("t1", "succeeded", { results: [result()] }),
      task("t2", "succeeded", { mediaType: "video", results: [result("video")] }),
    ]),
  ]);
  assert.deepEqual(launcherCopy(mixed, "done"), { key: "launcher.doneResults", count: 2 });
});

test("text-only replies and empty history fall back to plain copy", () => {
  const textOnly = summarizeLatestRound([
    message("reply", "assistant", [{ type: "text", content: "Here is a plan." } as MessageSegment]),
  ]);
  assert.deepEqual(launcherCopy(textOnly, "working"), { key: "launcher.thinking" });
  assert.deepEqual(launcherCopy(textOnly, "done"), { key: "launcher.replied" });

  const empty = summarizeLatestRound([]);
  assert.equal(empty.messageId, null);
  assert.deepEqual(launcherCopy(empty, "idle"), { key: "launcher.placeholder" });
});
