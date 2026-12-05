import assert from "node:assert/strict";
import { test } from "node:test";
import { appendLab as en } from "../../locales/en/canvas-append-lab";
import { appendLab as zh } from "../../locales/zh-CN/canvas-append-lab";
import {
  type AppendLabState,
  type AppendScenario,
  createAppendLabState,
  isLabWorking,
  appendLabReducer as reduce,
} from "./agent-append-lab-state";

const initial = (scenario: AppendScenario = "queued") =>
  createAppendLabState(scenario, ["Initial request", "First queued", "Second queued"]);
const draft = (state: AppendLabState, text: string) =>
  reduce(state, { type: "draft", draft: { text } });
const twoQueued = () => reduce(draft(initial(), "Second queued"), { type: "submit" });

test("scenarios start with zero, one, or two collapsed-ready queued messages", () => {
  assert.equal(initial("working").queue.length, 0);
  assert.equal(initial("queued").queue.length, 1);
  assert.equal(initial("paused").queue.length, 2);
  assert.equal(initial("paused").pause, "limit");
});

test("only completed runs advance exactly one message in FIFO order", () => {
  const state = twoQueued();
  const next = reduce(state, { type: "end", status: "completed" });
  assert.equal(next.runs.at(-1)?.message.text, "First queued");
  assert.equal(next.runs.at(-1)?.status, "working");
  assert.deepEqual(
    next.queue.map((item) => item.text),
    ["Second queued"],
  );
  assert.equal(next.runs[0]?.status, "completed");
  for (const status of ["failed", "limit", "stopped"] as const) {
    const paused = reduce(state, { type: "end", status });
    assert.deepEqual(paused.queue, state.queue);
    assert.equal(paused.pause, status);
    assert.equal(isLabWorking(paused), false);
  }
});

test("steering a nonempty draft keeps the same active run and leaves the queue alone", () => {
  const state = draft(twoQueued(), "Change the palette");
  const next = reduce(state, { type: "steer", source: "draft" });
  assert.equal(next.runs.length, state.runs.length);
  assert.equal(next.runs.at(-1)?.message.id, state.runs.at(-1)?.message.id);
  assert.equal(next.runs.at(-1)?.status, "working");
  assert.deepEqual(next.queue, state.queue);
  assert.equal(next.runs.at(-1)?.pendingSteers[0]?.text, "Change the palette");
  assert.equal(next.runs.at(-1)?.followups.length, 0);
  assert.equal(next.draft.text, "");
  assert.equal(next.pause, null);
});

test("steer-all accepts the entire queue in FIFO order without starting another run", () => {
  const state = twoQueued();
  const next = reduce(state, { type: "steer", source: "all" });
  assert.equal(next.runs.length, 1);
  assert.equal(next.runs[0]?.message.id, 1);
  assert.deepEqual(next.runs[0]?.pendingSteers, state.queue);
  assert.deepEqual(next.queue, []);
  const step = reduce(next, { type: "nextStep" });
  assert.deepEqual(step.runs[0]?.followups, state.queue);
  assert.deepEqual(step.runs[0]?.pendingSteers, []);
  assert.equal(step.runs[0]?.message.id, 1);
  assert.equal(step.runs[0]?.status, "working");
});

test("row steering affects just that item and preserves draft and remaining queue", () => {
  const state = draft(twoQueued(), "Unsaved composer draft");
  const next = reduce(state, { type: "steer", source: "item", id: state.queue[1]!.id });
  assert.equal(next.runs.length, state.runs.length);
  assert.equal(next.runs[0]?.pendingSteers[0]?.text, "Second queued");
  assert.deepEqual(next.queue, [state.queue[0]]);
  assert.deepEqual(next.draft, state.draft);
  assert.equal(next.pause, null);
  const idle = initial("paused");
  assert.strictEqual(reduce(idle, { type: "steer", source: "item", id: idle.queue[0]!.id }), idle);
  assert.strictEqual(reduce(idle, { type: "steer", source: "all" }), idle);
});

test("steering applies only at the explicit next step; completion cannot discard it", () => {
  const state = reduce(draft(initial(), "Keep this steer"), { type: "steer", source: "draft" });
  const blocked = reduce(state, { type: "end", status: "completed" });
  assert.equal(blocked.notice, "stepRequired");
  assert.deepEqual(blocked.runs, state.runs);
  assert.deepEqual(blocked.queue, state.queue);
  const applied = reduce(blocked, { type: "nextStep" });
  assert.equal(applied.runs[0]?.followups[0]?.text, "Keep this steer");
  assert.equal(applied.runs[0]?.pendingSteers.length, 0);
  assert.equal(reduce(applied, { type: "end", status: "completed" }).runs.length, 2);
});

test("stop preserves draft, queue, and received steering that has not applied", () => {
  const accepted = reduce(draft(initial(), "Not applied yet"), { type: "steer", source: "draft" });
  const state = draft(accepted, "Keep typing");
  const stopped = reduce(state, { type: "end", status: "stopped" });
  assert.deepEqual(stopped.draft, state.draft);
  assert.deepEqual(stopped.queue, state.queue);
  assert.deepEqual(stopped.runs[0]?.pendingSteers, state.runs[0]?.pendingSteers);
  assert.equal(stopped.runs[0]?.followups.length, 0);
  assert.equal(stopped.runs[0]?.status, "stopped");
  const resumed = reduce(stopped, { type: "resume" });
  assert.equal(resumed.runs.at(-1)?.message.text, "First queued");
  assert.equal(resumed.pause, null);
  assert.deepEqual(resumed.runs[0]?.pendingSteers, state.runs[0]?.pendingSteers);
});

test("inline editing preserves composer draft, queue position and snapshot metadata", () => {
  const withChips = reduce(draft(initial("working"), "Reference request"), {
    type: "draft",
    draft: { reference: true, image: true, skill: true },
  });
  const queued = reduce(withChips, { type: "submit" });
  const state = draft(queued, "Unsaved composer draft");
  const item = state.queue[0]!;
  const edited = reduce(state, { type: "edit", id: item.id, text: "Updated reference request" });
  assert.deepEqual(edited.draft, state.draft);
  assert.deepEqual(edited.queue[0], { ...item, text: "Updated reference request" });
  assert.equal(edited.queue.length, 1);
  const rejected = reduce(state, { type: "edit", id: item.id, text: "   " });
  assert.equal(rejected.notice, "emptyEdit");
  assert.deepEqual(rejected.queue, state.queue);
});

test("capacity, duplicate submission, and duplicate edits preserve rejected content", () => {
  const state = twoQueued();
  const duplicate = draft(state, " First queued ");
  const rejected = reduce(duplicate, { type: "submit" });
  assert.equal(rejected.notice, "duplicate");
  assert.deepEqual(rejected.draft, duplicate.draft);
  const full = reduce(draft(state, "Third queued"), { type: "submit" });
  const fourth = draft(full, "Fourth queued");
  const fullRejected = reduce(fourth, { type: "submit" });
  assert.equal(fullRejected.notice, "full");
  assert.deepEqual(fullRejected.draft, fourth.draft);
  assert.equal(fullRejected.queue.length, 3);
  const editRejected = reduce(state, {
    type: "edit",
    id: state.queue[1]!.id,
    text: "First queued",
  });
  assert.equal(editRejected.notice, "duplicate");
  assert.deepEqual(editRejected.queue, state.queue);
});

test("paused queues stay paused after completion of an independently sent run", () => {
  const state = draft(initial("paused"), "A separate request");
  const next = reduce(state, { type: "submit" });
  const queued = reduce(draft(next, "Another request"), { type: "submit" });
  assert.equal(queued.notice, "queuedPaused");
  const completed = reduce(queued, { type: "end", status: "completed" });
  assert.equal(completed.pause, "limit");
  assert.deepEqual(completed.queue, queued.queue);
  assert.equal(isLabWorking(completed), false);
});

test("reload pauses without auto-send, and empty queues leave no phantom pause", () => {
  const state = draft(twoQueued(), "Preserved draft");
  const reload = reduce(state, { type: "reload" });
  assert.equal(reload.pause, "reloaded");
  assert.deepEqual(reload.queue, state.queue);
  assert.deepEqual(reload.draft, state.draft);
  assert.equal(isLabWorking(reload), false);
  const cleared = reduce(reload, { type: "clear" });
  assert.equal(cleared.pause, null);
  assert.deepEqual(cleared.draft, state.draft);
  const single = reduce(initial("paused"), { type: "delete", id: 3 });
  assert.equal(reduce(single, { type: "delete", id: 2 }).pause, null);
  assert.equal(reduce(initial("working"), { type: "end", status: "stopped" }).pause, null);
});

test("English and Chinese prototype copy have matching leaf keys", () => {
  function keys(value: Record<string, unknown>, prefix = ""): string[] {
    return Object.entries(value)
      .flatMap(([key, child]) => {
        const path = `${prefix}${key}`;
        if (typeof child === "string") return [path];
        return keys(child as Record<string, unknown>, `${path}.`);
      })
      .sort();
  }
  assert.deepEqual(keys(en), keys(zh));
  assert.equal(zh.placeholderSteerAll, "Cmd/Ctrl+Enter 插话发送全部排队消息");
});
