import assert from "node:assert/strict";
import test from "node:test";
import {
  emptyMentionDisplay,
  type MentionDisplayStart,
  mentionDisplayReducer,
  mentionDisplayScope,
  startMentionDisplay,
} from "./mention-display-state";
import type { MentionAsset } from "./mention-library-model";

const image: MentionAsset = {
  folderId: null,
  part: {
    type: "asset",
    assetId: "image",
    title: "Image",
    media: { url: "https://example.com/i" },
  },
};
const start = (overrides: Partial<MentionDisplayStart> = {}): MentionDisplayStart => ({
  ownerId: "alice",
  scope: "search:Image",
  mode: "search",
  epoch: 1,
  query: "Image",
  recent: null,
  ...overrides,
});
const identity = { ownerId: "alice", scope: "search:Image", epoch: 1 };

test("new search keeps the actual selectable old assets for 299ms, then starts cold loading", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const previous = { ...emptyMentionDisplay, ...identity, mode: "search" as const, items: [image] };
  let state = startMentionDisplay(previous, start());
  assert.equal(state.phase, "debouncing");
  assert.deepEqual(state.items, [image]);
  setTimeout(() => {
    state = mentionDisplayReducer(state, { type: "request", ...identity });
  }, 300);
  t.mock.timers.tick(299);
  assert.deepEqual(state.items, [image]);
  assert.equal(state.phase, "debouncing");
  t.mock.timers.tick(1);
  assert.equal(state.phase, "loading");
  assert.deepEqual(state.items, []);
  state = mentionDisplayReducer(state, { type: "settle", ...identity, items: [image] });
  assert.equal(state.phase, "settled");
  assert.deepEqual(state.items, [image]);
});

test("the latest-query snapshot bypasses debounce and suppresses refresh skeletons, including empty snapshots", () => {
  for (const items of [[image], []]) {
    const state = startMentionDisplay(
      emptyMentionDisplay,
      start({ recent: { query: "Image", items } }),
    );
    assert.deepEqual(state.items, items);
    const refreshing = mentionDisplayReducer(state, { type: "request", ...identity });
    assert.equal(refreshing.phase, "settled");
    assert.deepEqual(refreshing.items, items);
    // A failed refresh replaces cached content, without an error/retry phase or skeleton.
    const failed = mentionDisplayReducer(refreshing, { type: "settle", ...identity, items: [] });
    assert.equal(failed.phase, "settled");
    assert.deepEqual(failed.items, []);
  }
});

test("other transport cache entries cannot bypass the search delay or expose another user's assets", () => {
  const previous = { ...emptyMentionDisplay, ...identity, mode: "search" as const, items: [image] };
  const state = startMentionDisplay(
    previous,
    start({ ownerId: "bob", recent: { query: "Other", items: [image] }, folderCache: [image] }),
  );
  assert.deepEqual(state.items, []);
  assert.equal(state.phase, "debouncing");
  assert.equal(state.hasCache, false);
});

test("scope, account and epoch checks reject obsolete request completions", () => {
  const state = startMentionDisplay(emptyMentionDisplay, start());
  for (const stale of [{ ownerId: "bob" }, { scope: "search:Old" }, { epoch: 0 }]) {
    assert.equal(
      mentionDisplayReducer(state, { type: "settle", ...identity, ...stale, items: [image] }),
      state,
    );
  }
  const closed = startMentionDisplay(state, start({ ownerId: null, epoch: 2 }));
  assert.deepEqual(closed.items, []);
  assert.equal(
    mentionDisplayReducer(closed, { type: "settle", ...identity, items: [image] }),
    closed,
  );
});

test("asset mutation invalidation clears retained snapshots but preserves the outstanding debounce", () => {
  const state = startMentionDisplay(
    emptyMentionDisplay,
    start({ recent: { query: "Image", items: [image] } }),
  );
  assert.equal(mentionDisplayReducer(state, { type: "invalidate", ownerId: "bob" }), state);
  const invalid = mentionDisplayReducer(state, { type: "invalidate", ownerId: "alice" });
  assert.deepEqual(invalid.items, []);
  assert.equal(invalid.phase, "debouncing");
  assert.equal(mentionDisplayReducer(invalid, { type: "request", ...identity }).phase, "loading");
});

test("root, unfiled and UUID scopes differ; folders retain warm content and settle failures empty", () => {
  assert.deepEqual(mentionDisplayScope("", undefined), { mode: "root", scope: "root" });
  assert.deepEqual(mentionDisplayScope("", null), { mode: "folder", scope: "folder:null" });
  assert.deepEqual(mentionDisplayScope("", "uuid"), { mode: "folder", scope: "folder:uuid" });
  const input = start({ mode: "folder", scope: "folder:null", query: "" });
  assert.equal(startMentionDisplay(emptyMentionDisplay, input).phase, "loading");
  for (const items of [[image], []]) {
    const warm = startMentionDisplay(emptyMentionDisplay, { ...input, folderCache: items });
    const refreshing = mentionDisplayReducer(warm, {
      type: "request",
      ...identity,
      scope: input.scope,
    });
    assert.equal(refreshing.phase, "settled");
    assert.deepEqual(refreshing.items, items);
    const failed = mentionDisplayReducer(refreshing, {
      type: "settle",
      ...identity,
      scope: input.scope,
      items: [],
    });
    assert.deepEqual(failed.items, []);
    assert.equal(failed.mode, "folder");
  }
  const root = startMentionDisplay(
    { ...emptyMentionDisplay, items: [image] },
    start({ ...mentionDisplayScope("", undefined) }),
  );
  assert.deepEqual(root.items, []);
  assert.equal(root.phase, "settled");
});
