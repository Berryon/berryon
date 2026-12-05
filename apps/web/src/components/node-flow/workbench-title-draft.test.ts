import assert from "node:assert/strict";
import test from "node:test";
import { createWorkbenchTitleDraft } from "./workbench-title-draft";

test("typing is local until commit and submitted text is trimmed once", () => {
  const draft = createWorkbenchTitleDraft("Canvas");
  const writes: string[] = [];
  draft.begin("Canvas");
  draft.edit("  New canvas  ");
  assert.equal(draft.read().dirty, true);
  assert.equal(writes.length, 0);
  assert.equal(
    draft.commit((value) => {
      writes.push(value);
      return true;
    }, false),
    "saved",
  );
  assert.deepEqual(writes, ["New canvas"]);
  assert.equal(draft.read().value, "New canvas");
  assert.equal(draft.read().editing, false);
  assert.equal(draft.read().dirty, false);
  assert.equal(
    draft.commit(() => {
      throw new Error("blur after Enter cannot duplicate commit");
    }, false),
    "closed",
  );
});

test("blank, whitespace and normalized same name restore the entry value without a write", () => {
  for (const value of ["", " \t ", "Canvas", "  Canvas  "]) {
    const draft = createWorkbenchTitleDraft("Canvas");
    draft.begin("Canvas");
    draft.edit(value);
    assert.equal(
      draft.commit(() => {
        throw new Error("unchanged names cannot write");
      }, false),
      "unchanged",
    );
    assert.equal(draft.read().value, "Canvas");
    assert.equal(draft.read().dirty, false);
  }
});

test("untouched legacy 33–100 character names remain intact without manufacturing a write", () => {
  for (const length of [33, 100]) {
    const value = "长".repeat(length);
    const draft = createWorkbenchTitleDraft(value);
    draft.begin(value);
    assert.equal(draft.read().tooLong, false);
    assert.equal(
      draft.commit(() => {
        throw new Error("untouched legacy title cannot write");
      }, false),
      "unchanged",
    );
    assert.equal(draft.read().value, value);
  }
});

test("32 UTF16 units are accepted, but oversized IME text stays editable rather than truncated", () => {
  const draft = createWorkbenchTitleDraft("Canvas");
  draft.begin("Canvas");
  draft.setComposing(true);
  assert.equal(draft.read().dirty, true);
  draft.edit("😀".repeat(17));
  assert.equal(
    draft.commit(() => {
      throw new Error("composition cannot write");
    }, false),
    "composing",
  );
  assert.equal(draft.setComposing(false), true);
  assert.equal(
    draft.commit(() => {
      throw new Error("oversized text cannot write");
    }, false),
    "tooLong",
  );
  assert.equal(draft.read().value.length, 34);
  assert.equal(draft.read().editing, true);
  draft.edit("😀".repeat(16));
  assert.equal(
    draft.commit(() => true, false),
    "saved",
  );
});

test("rejected or locked commits retain the editing session, draft and navigation protection", () => {
  for (const disabled of [true, false]) {
    const draft = createWorkbenchTitleDraft("Canvas");
    draft.begin("Canvas");
    draft.edit("Pending name");
    let attempts = 0;
    assert.equal(
      draft.commit(() => {
        attempts++;
        return false;
      }, disabled),
      "rejected",
    );
    assert.equal(attempts, disabled ? 0 : 1);
    draft.sync("Canvas");
    assert.equal(draft.read().value, "Pending name");
    assert.equal(draft.read().editing, true);
    assert.equal(draft.read().dirty, true);
    assert.equal(
      draft.commit(() => true, false),
      "saved",
    );
  }
});

test("ordinary external saves do not replace an open draft; closed sessions synchronize", () => {
  const draft = createWorkbenchTitleDraft("Canvas");
  draft.begin("Canvas");
  draft.edit("Local draft");
  draft.sync("Other response");
  assert.equal(draft.read().value, "Local draft");
  assert.equal(
    draft.commit(() => true, false),
    "saved",
  );
  draft.sync("Confirmed server title");
  assert.equal(draft.read().value, "Confirmed server title");
});

test("a failed attempt reopens intact, and a blank retry restores the confirmed baseline without saving", () => {
  const draft = createWorkbenchTitleDraft("Confirmed canvas");
  draft.begin("Confirmed canvas");
  draft.edit("Failed name");
  assert.equal(
    draft.commit(() => true, false),
    "saved",
  );
  draft.sync("Confirmed canvas");
  assert.equal(
    draft.settle({
      sequence: 1,
      value: "Failed name",
      saved: false,
      confirmedTitle: "Confirmed canvas",
    }),
    true,
  );
  assert.equal(draft.read().editing, true);
  assert.equal(draft.read().value, "Failed name");
  assert.equal(draft.read().dirty, true);
  draft.edit(" ");
  assert.equal(
    draft.commit(() => {
      throw new Error("blank retry cannot write");
    }, false),
    "unchanged",
  );
  assert.equal(draft.read().value, "Confirmed canvas");
  assert.equal(draft.read().dirty, false);
});

test("unchanged failed text is a new retry, and its successful outcome settles cleanly", () => {
  const draft = createWorkbenchTitleDraft("Canvas");
  const writes: string[] = [];
  const save = (value: string) => {
    writes.push(value);
    return true;
  };
  draft.begin("Canvas");
  draft.edit("Retry me");
  draft.commit(save, false);
  draft.sync("Canvas");
  draft.settle({ sequence: 1, value: "Retry me", saved: false, confirmedTitle: "Canvas" });
  assert.equal(draft.commit(save, false), "saved");
  assert.deepEqual(writes, ["Retry me", "Retry me"]);
  assert.equal(
    draft.settle({ sequence: 2, value: "Retry me", saved: true, confirmedTitle: "Retry me" }),
    true,
  );
  assert.equal(draft.read().editing, false);
  assert.equal(draft.read().dirty, false);
});

test("a stale failed outcome cannot reopen a newer editing session or replay after it closes", () => {
  const draft = createWorkbenchTitleDraft("Canvas");
  draft.begin("Canvas");
  draft.edit("First attempt");
  draft.commit(() => true, false);
  draft.begin("First attempt");
  draft.edit("New local draft");
  const outcome = { sequence: 1, value: "First attempt", saved: false, confirmedTitle: "Canvas" };
  assert.equal(draft.settle(outcome), false);
  assert.equal(draft.read().value, "New local draft");
  draft.commit(() => true, false);
  assert.equal(draft.settle(outcome), false);
  assert.equal(draft.read().editing, false);
});

test("cancel discards the draft and restores the committed title", () => {
  const draft = createWorkbenchTitleDraft("Original");
  draft.begin("Original");
  draft.edit("Discarded");
  assert.equal(draft.read().editing, true);
  assert.equal(draft.cancel(), true);
  const state = draft.read();
  assert.equal(state.editing, false);
  assert.equal(state.value, "Original");
  assert.equal(state.dirty, false);
  assert.equal(state.rejected, false);
});

test("cancel is a no-op when not editing", () => {
  const draft = createWorkbenchTitleDraft("Original");
  assert.equal(draft.cancel(), false);
});

test("cancel clears composing, rejected and pending commit state", () => {
  const draft = createWorkbenchTitleDraft("Original");
  draft.begin("Original");
  draft.setComposing(true);
  draft.edit("Composing draft");
  let saves = 0;
  // A commit while composing defers (pendingCommit) instead of saving.
  assert.equal(
    draft.commit(() => {
      saves += 1;
      return true;
    }, false),
    "composing",
  );
  draft.cancel();
  const afterComposing = draft.read();
  assert.equal(afterComposing.composing, false);
  assert.equal(afterComposing.editing, false);
  assert.equal(afterComposing.dirty, false);
  assert.equal(afterComposing.rejected, false);
  assert.equal(afterComposing.value, "Original");
  // The deferred commit is dropped: finishComposing no longer retries a save.
  assert.equal(draft.setComposing(false), false);
  assert.equal(saves, 0);

  // A rejected commit leaves the draft editing; Escape must clear the rejection and restore.
  draft.begin("Original");
  draft.edit("Rejected title");
  assert.equal(
    draft.commit(() => false, false),
    "rejected",
  );
  assert.equal(draft.read().rejected, true);
  assert.equal(draft.cancel(), true);
  const afterRejected = draft.read();
  assert.equal(afterRejected.rejected, false);
  assert.equal(afterRejected.editing, false);
  assert.equal(afterRejected.value, "Original");
});
