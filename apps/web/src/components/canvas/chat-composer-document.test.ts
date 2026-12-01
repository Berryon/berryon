import assert from "node:assert/strict";
import test from "node:test";
import {
  buildComposerReferenceContent,
  hasComposerContent,
  removeUnsupportedComposerSkills,
  serializeComposerDocument,
  trimComposerContent,
} from "./chat-composer-document";

test("reference insertion leaves editable space after every capsule", () => {
  const content = buildComposerReferenceContent([
    {
      id: "a",
      url: "https://cdn.example.com/a.png",
      uploadedUrl: "",
      label: "Reference 1",
      pending: true,
      uploadState: "ready",
    },
  ]);

  assert.equal(content.at(-1)?.type, "text");
  assert.equal(content.at(-1)?.text, " ");
});

test("composer serialization preserves text and independent reference order", () => {
  const editorJson = {
    type: "doc",
    content: [
      {
        type: "paragraph",
        content: [
          { type: "text", text: "Use " },
          {
            type: "composerReference",
            attrs: {
              id: "a",
              url: "https://cdn.example.com/a.png",
              label: "Reference 1",
            },
          },
          {
            type: "composerReference",
            attrs: {
              id: "b",
              url: "https://cdn.example.com/b.png",
              label: "Reference 2",
            },
          },
          { type: "text", text: " for the layout" },
        ],
      },
    ],
  };
  const result = serializeComposerDocument(editorJson);

  assert.deepEqual(result.content, [
    { type: "text", content: "Use " },
    {
      type: "references",
      items: [
        { id: "a", url: "https://cdn.example.com/a.png", label: "Reference 1" },
        { id: "b", url: "https://cdn.example.com/b.png", label: "Reference 2" },
      ],
    },
    { type: "text", content: " for the layout" },
  ]);
  assert.deepEqual(
    result.references.map((reference) => reference.id),
    ["a", "b"],
  );
  assert.equal(hasComposerContent(result.content), true);
  assert.deepEqual(result.editorJson, editorJson);
});

test("a reference-only composer document can be sent", () => {
  assert.equal(
    hasComposerContent([
      {
        type: "references",
        items: [{ id: "a", url: "https://cdn.example.com/a.png", label: "Reference 1" }],
      },
    ]),
    true,
  );
});

test("skill serialization sends only its id and keeps the display title", () => {
  const result = serializeComposerDocument({
    type: "doc",
    content: [
      {
        type: "paragraph",
        content: [
          { type: "text", text: "Make this " },
          { type: "composerSkill", attrs: { skillId: "photo-to-crayon", title: "Crayon Drawing" } },
          { type: "text", text: " please" },
        ],
      },
    ],
  });

  assert.deepEqual(result.content, [
    { type: "text", content: "Make this " },
    { type: "skill", skillId: "photo-to-crayon" },
    { type: "text", content: " please" },
  ]);
  assert.equal(result.text, "Make this @Crayon Drawing please");
  assert.deepEqual(result.skill, { skillId: "photo-to-crayon", title: "Crayon Drawing" });
});

test("send trims edge whitespace without editing the draft or interior paragraph spacing", () => {
  const content = [{ type: "text" as const, content: " \t\n\n  First\n\n  Second  \r\n\u00a0" }];
  const before = structuredClone(content);
  assert.deepEqual(trimComposerContent(content), [{ type: "text", content: "First\n\n  Second" }]);
  assert.deepEqual(content, before);
  assert.deepEqual(trimComposerContent([{ type: "text", content: " \n\t" }]), []);
  assert.deepEqual(trimComposerContent([]), []);
});

test("send keeps reference and skill order and whitespace inside a mixed message", () => {
  const reference = {
    type: "references" as const,
    items: [{ id: "image", url: "https://cdn.example.com/crop.png", label: "Crop" }],
  };
  const middle = [
    { type: "text" as const, content: "Use " },
    reference,
    { type: "text" as const, content: " with\n\n" },
    { type: "skill" as const, skillId: "photo-to-crayon" },
  ];
  assert.deepEqual(
    trimComposerContent([
      { type: "text", content: "\n " },
      ...middle,
      { type: "text", content: " \n" },
      { type: "text", content: "\t" },
    ]),
    middle,
  );
  assert.deepEqual(
    trimComposerContent([
      { type: "text", content: "\n" },
      reference,
      { type: "text", content: " " },
    ]),
    [reference],
  );
});

test("a selected Skill keeps its catalog version in the captured editor snapshot", () => {
  const attrs = { skillId: "photo-to-crayon", title: "Crayon Drawing", version: "2026-11-10-v2" };
  const editorJson = {
    type: "doc",
    content: [{ type: "paragraph", content: [{ type: "composerSkill", attrs }] }],
  };
  const captured = serializeComposerDocument(editorJson);
  assert.deepEqual(captured.skill, attrs);
  assert.deepEqual(captured.content, [{ type: "skill", skillId: attrs.skillId }]);
  assert.deepEqual(serializeComposerDocument(structuredClone(captured.editorJson)).skill, attrs);
});

test("restoring an editor draft removes obsolete skill chips and keeps the message", () => {
  const text = { type: "text", text: "Keep this prompt" };
  const obsolete = { type: "composerSkill", attrs: { skillId: "ascii-art-generator" } };
  const doc = { type: "doc", content: [{ type: "paragraph", content: [obsolete, text] }] };
  const restored = serializeComposerDocument(removeUnsupportedComposerSkills(doc));
  assert.equal(restored.skill, undefined);
  assert.deepEqual(restored.editorJson.content?.[0].content, [text]);
  assert.deepEqual(restored.content, [{ type: "text", content: text.text }]);
});

test("a deliverable alone survives draft restoration and serialization", () => {
  const doc = {
    type: "doc",
    content: [
      {
        type: "paragraph",
        content: [
          { type: "composerSkill", attrs: { skillId: "logo-brand-board", title: "Brand board" } },
        ],
      },
    ],
  };
  assert.deepEqual(serializeComposerDocument(removeUnsupportedComposerSkills(doc)).content, [
    { type: "skill", skillId: "logo-brand-board" },
  ]);
});
