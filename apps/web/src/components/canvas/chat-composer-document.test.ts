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

test("inline pins become one ordered pins segment numbered by message order", () => {
  const pinNode = (pinId: string, x: number, note: string, number = 9) => ({
    type: "composerPin",
    attrs: {
      pinId,
      number,
      imageUrl: "https://cdn.berryon.ai/projects/p/images/original.png",
      shapeId: "shape:poster",
      imageLabel: "Poster",
      x,
      y: 0.5,
      note,
    },
  });
  const serialized = serializeComposerDocument({
    type: "doc",
    content: [
      {
        type: "paragraph",
        content: [
          { type: "text", text: "Two directions on the original " },
          pinNode("pin-b", 0.4999, " 杯身换宝蓝 "),
          pinNode("pin-a", 0.25, ""),
        ],
      },
    ],
  });
  assert.equal(serialized.text, "Two directions on the original ");
  assert.deepEqual(
    serialized.pins.map((pin) => [pin.pinId, pin.number]),
    [
      ["pin-b", 1],
      ["pin-a", 2],
    ],
  );
  const pins = serialized.content.at(-1);
  assert.deepEqual(pins, {
    type: "pins",
    items: [
      {
        id: "pin-b",
        number: 1,
        image: {
          url: "https://cdn.berryon.ai/projects/p/images/original.png",
          shapeId: "shape:poster",
          label: "Poster",
        },
        x: 0.4999,
        y: 0.5,
        note: "杯身换宝蓝",
      },
      {
        id: "pin-a",
        number: 2,
        image: {
          url: "https://cdn.berryon.ai/projects/p/images/original.png",
          shapeId: "shape:poster",
          label: "Poster",
        },
        x: 0.25,
        y: 0.5,
      },
    ],
  });
  // Trimming keeps the pins after the text.
  assert.deepEqual(trimComposerContent(serialized.content).at(-1), pins);
  const first = trimComposerContent(serialized.content)[0];
  assert.deepEqual(first, { type: "text", content: "Two directions on the original" });
});

test("a pin needs its own instruction or message text before it can be sent", () => {
  const pin = {
    id: "pin-1",
    number: 1,
    image: { url: "https://cdn.berryon.ai/a.png" },
    x: 0.5,
    y: 0.5,
  };
  assert.equal(hasComposerContent([{ type: "pins", items: [pin] }]), false);
  assert.equal(hasComposerContent([{ type: "pins", items: [{ ...pin, note: "blue" }] }]), true);
  assert.equal(
    hasComposerContent([
      { type: "text", content: "make it blue" },
      { type: "pins", items: [pin] },
    ]),
    true,
  );
});

test("invalid pin nodes are dropped instead of sent", () => {
  const serialized = serializeComposerDocument({
    type: "doc",
    content: [
      {
        type: "paragraph",
        content: [
          { type: "composerPin", attrs: { pinId: "p", imageUrl: "https://cdn/a.png", x: 2, y: 0 } },
        ],
      },
    ],
  });
  assert.deepEqual(serialized.pins, []);
  assert.deepEqual(serialized.content, []);
});

test("retains structured inspiration in a restored mixed draft and counts edits as user input", () => {
  const original = "Search for similar references.";
  const intent = { kind: "similar", cardId: crypto.randomUUID() };
  const marked = {
    type: "text",
    text: original,
    marks: [{ type: "inspiration", attrs: { original, intent } }],
  };
  const doc = {
    type: "doc",
    content: [
      {
        type: "paragraph",
        content: [
          { type: "text", text: "只看黑白。" },
          marked,
          { type: "text", text: "不用生图。" },
        ],
      },
    ],
  };
  const { content } = serializeComposerDocument(JSON.parse(JSON.stringify(doc)));
  assert.deepEqual(content, [
    { type: "text", content: "只看黑白。" },
    { type: "text", content: original, inspiration: intent },
    { type: "text", content: "不用生图。" },
  ]);
  marked.text = "Search for similar 和纸 references.";
  const edited = serializeComposerDocument(doc).content;
  assert.equal(
    edited
      .flatMap((part) => (part.type === "text" && !part.inspiration ? [part.content] : []))
      .join(""),
    "只看黑白。和纸 不用生图。",
  );
  assert.equal(
    edited.map((part) => (part.type === "text" ? part.content : "")).join(""),
    `只看黑白。${marked.text}不用生图。`,
  );
  marked.text = "用中文回复。";
  assert.deepEqual(serializeComposerDocument(doc).content, [
    { type: "text", content: "只看黑白。用中文回复。不用生图。" },
  ]);
});
