import assert from "node:assert/strict";
import test from "node:test";
import {
  canClearCapturedDraft,
  getComposerSubmitIntent,
  getImmutableComposerNodes,
} from "./chat-composer-intent";

const enter = {
  key: "Enter",
  shiftKey: false,
  metaKey: false,
  ctrlKey: false,
  isComposing: false,
  keyCode: 13,
  repeat: false,
};

test("plain Enter queues, either command key steers, while editing and IME keep their keys", () => {
  assert.equal(getComposerSubmitIntent(enter, false), "queue");
  assert.equal(getComposerSubmitIntent({ ...enter, metaKey: true }, false), "steer");
  assert.equal(getComposerSubmitIntent({ ...enter, ctrlKey: true }, false), "steer");
  assert.equal(getComposerSubmitIntent({ ...enter, shiftKey: true, metaKey: true }, false), null);
  assert.equal(getComposerSubmitIntent({ ...enter, isComposing: true }, false), null);
  assert.equal(getComposerSubmitIntent({ ...enter, keyCode: 229 }, false), null);
  assert.equal(getComposerSubmitIntent(enter, true), null);
  assert.equal(getComposerSubmitIntent({ ...enter, repeat: true }, false), "ignore");
  assert.equal(getComposerSubmitIntent({ ...enter, key: "a" }, false), null);
});

test("capturing a draft never clears newer typing or a different project", () => {
  assert.equal(canClearCapturedDraft(5, 5, "project-a", "project-a"), true);
  assert.equal(canClearCapturedDraft(5, 6, "project-a", "project-a"), false);
  assert.equal(canClearCapturedDraft(5, 5, "project-a", "project-b"), false);
  assert.equal(canClearCapturedDraft(5, 5, "project-a", null), false);
});

test("inline queue edits preserve ordered reference and Skill nodes, including upload metadata", () => {
  const reference = {
    type: "composerReference",
    attrs: {
      id: "image-1",
      url: "https://example.com/image.png",
      uploadedUrl: "https://example.com/image.png",
      label: "Image",
      pending: false,
      uploadState: "ready",
    },
  };
  const skill = { type: "composerSkill", attrs: { skillId: "portrait", title: "Portrait" } };
  const document = {
    type: "doc",
    content: [
      {
        type: "paragraph",
        content: [
          { type: "text", text: "Before " },
          reference,
          { type: "text", text: " after " },
          skill,
        ],
      },
    ],
  };
  const edited = structuredClone(document);
  edited.content[0].content[0] = { type: "text", text: "New words " };
  assert.deepEqual(getImmutableComposerNodes(edited), getImmutableComposerNodes(document));
  edited.content[0].content.reverse();
  assert.notDeepEqual(getImmutableComposerNodes(edited), getImmutableComposerNodes(document));
  assert.deepEqual(getImmutableComposerNodes(document), [reference, skill]);
});
