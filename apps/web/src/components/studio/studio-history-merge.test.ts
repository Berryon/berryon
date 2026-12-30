import assert from "node:assert/strict";
import test from "node:test";
import type { StudioHistoryPage, StudioMediaFact, StudioTask } from "./studio-api";
import { mergeStudioHistoryPoll } from "./studio-history-merge";

const cursor = (id: string) => ({ createdAt: "2026-01-01T00:00:00.000Z", id });
const fact = (width: number): StudioMediaFact => ({
  width,
  height: width,
  fileSize: width,
  mimeType: "image/png",
});

function task(id: string, patch: Partial<StudioTask> = {}): StudioTask {
  return { id, status: "succeeded", ...patch } as StudioTask;
}

function page(
  tasks: StudioTask[],
  nextCursor: StudioHistoryPage["nextCursor"] = null,
  mediaFacts: StudioHistoryPage["mediaFacts"] = {},
): StudioHistoryPage {
  return { tasks, nextCursor, mediaFacts };
}

test("a finished task updates in place and its media facts merge", () => {
  const pages = [
    page([task("a", { status: "running" }), task("b", { status: "running" })], cursor("p1"), {
      existing: fact(100),
    }),
    page([task("c")], cursor("p2"), { shared: fact(200) }),
  ];
  const merged = mergeStudioHistoryPoll(pages, [
    page([task("b", { status: "succeeded", results: [] })], cursor("ignored"), {
      b: fact(800),
      shared: fact(640),
    }),
  ]);

  assert.deepEqual(
    merged[0]?.tasks.map((item) => [item.id, item.status]),
    [
      ["a", "running"],
      ["b", "succeeded"],
    ],
  );
  assert.deepEqual(merged[0]?.nextCursor, cursor("p1"));
  assert.deepEqual(merged[1]?.nextCursor, cursor("p2"));
  assert.deepEqual(merged[0]?.mediaFacts, { existing: fact(100), b: fact(800) });
  assert.deepEqual(merged[1]?.mediaFacts, { shared: fact(640) });
});

test("new tasks on top are prepended without dropping rows pushed off page one", () => {
  const pages = [page([task("a"), task("b"), task("c")], cursor("p1")), page([task("d")], null)];
  const merged = mergeStudioHistoryPoll(pages, [
    page([task("n2"), task("n1"), task("a")], cursor("p2")),
  ]);

  assert.deepEqual(
    merged[0]?.tasks.map((item) => item.id),
    ["n2", "n1", "a", "b", "c"],
  );
  assert.deepEqual(
    merged[1]?.tasks.map((item) => item.id),
    ["d"],
  );
  assert.deepEqual(merged[0]?.nextCursor, cursor("p1"));
  assert.deepEqual(merged[1]?.nextCursor, null);
});

test("a deleted or shifted-away row stays until a full refetch", () => {
  const pages = [page([task("a"), task("b")], cursor("p1")), page([task("c")], null)];
  const merged = mergeStudioHistoryPoll(pages, [page([], cursor("other"))]);

  assert.deepEqual(
    merged.map((item) => item.tasks.map((entry) => entry.id)),
    [["a", "b"], ["c"]],
  );
  assert.deepEqual(merged[0]?.nextCursor, cursor("p1"));
});

test("duplicate ids in updates or cached pages collapse to one updated row", () => {
  const pages = [
    page([task("a", { status: "running" }), task("a", { status: "queued" }), task("b")]),
  ];
  const merged = mergeStudioHistoryPoll(pages, [
    page([task("c", { status: "running" }), task("c", { status: "succeeded" }), task("a")]),
  ]);

  assert.deepEqual(
    merged[0]?.tasks.map((item) => [item.id, item.status]),
    [
      ["c", "succeeded"],
      ["a", "succeeded"],
      ["b", "succeeded"],
    ],
  );
});

test("an empty poll page leaves rows, cursors and facts untouched", () => {
  const pages = [page([task("a")], cursor("p1"), { a: fact(10) }), page([task("b")], null)];
  const merged = mergeStudioHistoryPoll(pages, [page([], cursor("ignored"))]);

  assert.deepEqual(
    merged.map((item) => item.tasks.map((entry) => entry.id)),
    [["a"], ["b"]],
  );
  assert.deepEqual(merged[0]?.nextCursor, cursor("p1"));
  assert.deepEqual(merged[0]?.mediaFacts, { a: fact(10) });
  assert.deepEqual(mergeStudioHistoryPoll([], [page([task("a")])]), []);
});
