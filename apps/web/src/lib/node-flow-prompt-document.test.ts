import assert from "node:assert/strict";
import test from "node:test";
import { closeHistory, history, undo } from "@tiptap/pm/history";
import { Schema } from "@tiptap/pm/model";
import { AllSelection, EditorState, Plugin, TextSelection } from "@tiptap/pm/state";
import {
  createPromptAtomBackspace,
  createPromptPasteSlice,
  createPromptSyncTransaction,
  documentToPromptParts,
  MAX_PROMPT_LENGTH,
  MAX_PROMPT_PARTS,
  normalizePromptParts,
  PROMPT_ASSET_NODE,
  PROMPT_IMAGE_SLOT_NODE,
  previewPromptTransaction,
  promptPartsToDocument,
  promptTransactionWithinCapacity,
} from "./node-flow-prompt-document";

test("legacy HTML, Chinese, marker strings and multiple newlines remain literal", () => {
  const prompt = '<span data-node-id="other">{{Image 1}}</span> 中文\n\n末行\n';
  const doc = promptPartsToDocument(prompt);
  assert.deepEqual(documentToPromptParts(doc), [{ type: "text", text: prompt }]);
  assert.equal(JSON.stringify(doc).includes('"nodeFlowReference"'), false);
});

test("structured references preserve duplicate stable identities through JSON", () => {
  const parts = [
    { type: "text" as const, text: "前\n" },
    { type: "reference" as const, nodeId: "stable-2" },
    { type: "text" as const, text: " 和 " },
    { type: "reference" as const, nodeId: "stable-2" },
    { type: "text" as const, text: "\n\n" },
  ];
  const restored = JSON.parse(JSON.stringify(promptPartsToDocument("ignored", parts)));
  assert.deepEqual(documentToPromptParts(restored), parts);
});

test("empty document and paragraph boundaries have predictable text", () => {
  assert.deepEqual(documentToPromptParts(promptPartsToDocument("")), []);
  assert.deepEqual(documentToPromptParts({ type: "doc" }), []);
  assert.deepEqual(
    documentToPromptParts({
      type: "doc",
      content: [
        { type: "paragraph", content: [{ type: "text", text: "a" }] },
        { type: "paragraph" },
        { type: "paragraph", content: [{ type: "text", text: "b" }] },
      ],
    }),
    [{ type: "text", text: "a\n\n\n\nb" }],
  );
});

test("capacity limits reject oversized input without silently truncating it", () => {
  assert.equal(normalizePromptParts("x".repeat(MAX_PROMPT_LENGTH)).length, 1);
  assert.throws(() => normalizePromptParts("x".repeat(MAX_PROMPT_LENGTH + 1)), /promptTooLong/);
  assert.throws(
    () =>
      normalizePromptParts(
        "",
        Array.from({ length: MAX_PROMPT_PARTS + 1 }, () => ({ type: "reference", nodeId: "a" })),
      ),
    /promptTooManyParts/,
  );
  assert.throws(
    () => normalizePromptParts("", [{ type: "reference", nodeId: "" }]),
    /invalidReference/,
  );
});

const promptSchema = new Schema({
  nodes: {
    doc: { content: "paragraph+" },
    paragraph: { content: "inline*", group: "block" },
    text: { group: "inline" },
    hardBreak: { inline: true, group: "inline" },
    nodeFlowReference: { inline: true, group: "inline", atom: true, attrs: { nodeId: {} } },
    nodeFlowImageSlot: { inline: true, group: "inline", atom: true, attrs: { number: {} } },
    nodeFlowAsset: {
      inline: true,
      group: "inline",
      atom: true,
      attrs: {
        assetId: {},
        title: {},
        media: {},
        previewUrl: { default: undefined },
      },
    },
  },
});

test("image slots roundtrip number only and validate the shared bounds", () => {
  const parts = [
    { type: "text" as const, text: "GN09 " },
    { type: "image-slot" as const, number: 1 },
    { type: "text" as const, text: " " },
    { type: "image-slot" as const, number: 14 },
  ];
  const document = promptPartsToDocument("ignored", parts);
  assert.equal(document.content?.[0].content?.[1].type, PROMPT_IMAGE_SLOT_NODE);
  assert.deepEqual(documentToPromptParts(document), parts);
  assert.deepEqual(documentToPromptParts(promptSchema.nodeFromJSON(document).toJSON()), parts);
  for (const number of [0, 15, 1.5, Infinity, NaN]) {
    assert.throws(() => normalizePromptParts("", [{ type: "image-slot", number }]));
    assert.throws(() =>
      documentToPromptParts({
        type: "doc",
        content: [
          { type: "paragraph", content: [{ type: PROMPT_IMAGE_SLOT_NODE, attrs: { number } }] },
        ],
      }),
    );
  }
  assert.equal(
    promptTransactionWithinCapacity(promptState("", parts).tr.insertText("!", 1), []),
    true,
  );
});

test("slot Backspace is an ordinary undoable atom deletion and ignores text/ranges", () => {
  let state = promptState("", [{ type: "image-slot", number: 2 }]);
  state = state.apply(state.tr.setSelection(TextSelection.create(state.doc, 2)));
  const before = state.doc;
  const deletion = createPromptAtomBackspace(state);
  assert.ok(deletion);
  state = state.apply(deletion);
  assert.deepEqual(partsOf(state), []);
  assert.equal(
    undo(state, (transaction) => {
      state = state.apply(transaction);
    }),
    true,
  );
  assert.equal(state.doc.eq(before), true);
  const text = promptState("text");
  assert.equal(createPromptAtomBackspace(text), null);
  assert.equal(
    createPromptAtomBackspace(state.apply(state.tr.setSelection(new AllSelection(state.doc)))),
    null,
  );
});

test("slot disconnection sync preserves independent text history and does not resurrect the slot", () => {
  let state = promptState("", [
    { type: "image-slot", number: 1 },
    { type: "text", text: " " },
  ]);
  state = state.apply(closeHistory(state.tr).insertText("after", state.doc.content.size - 1));
  const deletion = createPromptSyncTransaction(state, promptPartsToDocument("after"));
  assert.ok(deletion);
  assert.equal(deletion.getMeta("addToHistory"), false);
  assert.equal(deletion.steps.length, 1);
  state = state.apply(deletion);
  assert.deepEqual(partsOf(state), [{ type: "text", text: "after" }]);
  assert.equal(
    undo(state, (transaction) => {
      state = state.apply(transaction);
    }),
    true,
  );
  assert.deepEqual(partsOf(state), []);
});

function promptState(prompt = "", parts?: Parameters<typeof promptPartsToDocument>[1]) {
  return EditorState.create({
    schema: promptSchema,
    doc: promptSchema.nodeFromJSON(promptPartsToDocument(prompt, parts)),
    plugins: [history()],
  });
}

function partsOf(state: EditorState) {
  return documentToPromptParts(state.doc.toJSON());
}

test("external attachment deletion preserves text undo without restoring the detached chip", () => {
  let state = promptState();
  state = state.apply(closeHistory(state.tr).insertText("前文", 1));
  const chipPosition = state.doc.content.size - 1;
  state = state.apply(
    closeHistory(state.tr)
      .insert(chipPosition, promptSchema.nodes.nodeFlowReference.create({ nodeId: "detached" }))
      .insertText(" ", chipPosition + 1),
  );
  state = state.apply(closeHistory(state.tr).insertText("后文", state.doc.content.size - 1));
  const transaction = createPromptSyncTransaction(state, promptPartsToDocument("前文后文"));
  assert.ok(transaction);
  assert.equal(transaction.getMeta("addToHistory"), false);
  assert.equal(transaction.steps.length, 1);
  state = state.apply(transaction);
  assert.deepEqual(partsOf(state), [{ type: "text", text: "前文后文" }]);

  assert.equal(
    undo(state, (next) => {
      state = state.apply(next);
    }),
    true,
  );
  assert.deepEqual(partsOf(state), [{ type: "text", text: "前文" }]);
  let remainingUndos = 0;
  while (
    undo(state, (next) => {
      state = state.apply(next);
    })
  ) {
    assert.ok(++remainingUndos < 5);
    assert.ok(partsOf(state).every((part) => part.type === "text"));
  }
  assert.deepEqual(partsOf(state), []);
});

test("attachment sync deletes repeated atoms and one ASCII space each using separate local steps", () => {
  const state = promptState("", [
    { type: "text", text: "A" },
    { type: "reference", nodeId: "detached" },
    { type: "text", text: "  B" },
    { type: "reference", nodeId: "retained" },
    { type: "text", text: " C" },
    { type: "reference", nodeId: "detached" },
    { type: "text", text: " D" },
  ]);
  const target = promptPartsToDocument("", [
    { type: "text", text: "A B" },
    { type: "reference", nodeId: "retained" },
    { type: "text", text: " CD" },
  ]);
  const transaction = createPromptSyncTransaction(state, target);
  assert.ok(transaction);
  assert.equal(transaction.steps.length, 2);
  assert.deepEqual(partsOf(state.apply(transaction)), documentToPromptParts(target));
});

test("other external edits use the minimum differing interval and preserve unaffected history", () => {
  let state = promptState("prefix old suffix");
  state = state.apply(closeHistory(state.tr).insertText("!", state.doc.content.size - 1));
  const target = promptPartsToDocument("prefix new suffix!");
  const transaction = createPromptSyncTransaction(state, target);
  assert.ok(transaction);
  assert.deepEqual(transaction.steps[0].toJSON(), {
    stepType: "replace",
    from: 8,
    to: 11,
    slice: { content: [{ type: "text", text: "new" }] },
  });
  state = state.apply(transaction);
  assert.deepEqual(partsOf(state), documentToPromptParts(target));
  assert.equal(
    undo(state, (next) => {
      state = state.apply(next);
    }),
    true,
  );
  assert.deepEqual(partsOf(state), [{ type: "text", text: "prefix new suffix" }]);
});

test("attachment cleanup candidate must match incoming text before it can be applied", () => {
  const state = promptState("", [
    { type: "text", text: "prefix " },
    { type: "reference", nodeId: "detached" },
    { type: "text", text: " suffix" },
  ]);
  const target = promptPartsToDocument("prefix CHANGED suffix");
  const transaction = createPromptSyncTransaction(state, target);
  assert.ok(transaction);
  assert.deepEqual(partsOf(state.apply(transaction)), documentToPromptParts(target));
  assert.equal(createPromptSyncTransaction(state.apply(transaction), target), null);
});

test("minimum diff handles overlapping identical text, empty prompts and line breaks", () => {
  for (const [before, after] of [
    ["a", "aa"],
    ["aa", "a"],
    ["", "a"],
    ["a", ""],
    ["same\nline", "same\nnew line"],
  ]) {
    const state = promptState(before);
    const target = promptPartsToDocument(after);
    const transaction = createPromptSyncTransaction(state, target);
    assert.ok(transaction);
    assert.equal(state.apply(transaction).doc.eq(promptSchema.nodeFromJSON(target)), true);
  }
});

test("rejected input preserves accepted text, references and undo before updating live state", () => {
  for (const rejectedKind of ["text", "replacement", "reference"]) {
    let state = promptState();
    state = state.apply(closeHistory(state.tr).insertText("旧文", 1));
    const chipPosition = state.doc.content.size - 1;
    state = state.apply(
      closeHistory(state.tr)
        .insert(chipPosition, promptSchema.nodes.nodeFlowReference.create({ nodeId: "accepted" }))
        .insertText(" ", chipPosition + 1),
    );
    state = state.apply(closeHistory(state.tr).insertText("后文", state.doc.content.size - 1));
    const acceptedDocument = state.doc.toJSON();
    const position = state.doc.content.size - 1;
    // Do not close history here: real typing can share an event with accepted earlier text.
    const rejectedInput = state.tr;
    if (rejectedKind === "text") rejectedInput.insertText("拒绝的新输入", position);
    else if (rejectedKind === "replacement") rejectedInput.insertText("拒绝的较长替换", 1, 3);
    else {
      rejectedInput
        .insert(position, promptSchema.nodes.nodeFlowReference.create({ nodeId: "rejected" }))
        .insertText(" ", position + 1);
    }
    const candidate = previewPromptTransaction(state, rejectedInput);
    assert.ok(candidate);
    assert.notDeepEqual(candidate.doc.toJSON(), acceptedDocument);
    // A false graph commit omits next(transaction); previewing has no live side effects.
    assert.deepEqual(state.doc.toJSON(), acceptedDocument);
    assert.equal(
      undo(state, (transaction) => {
        state = state.apply(transaction);
      }),
      true,
    );
    assert.deepEqual(partsOf(state), [
      { type: "text", text: "旧文" },
      { type: "reference", nodeId: "accepted" },
      { type: "text", text: " " },
    ]);
    let remainingUndos = 0;
    while (
      undo(state, (transaction) => {
        state = state.apply(transaction);
      })
    ) {
      assert.ok(++remainingUndos < 5);
      assert.ok(
        partsOf(state).every((part) => part.type !== "reference" || part.nodeId !== "rejected"),
      );
    }
    assert.deepEqual(partsOf(state), []);
  }
});

test("transaction preview respects pure filters and does not apply history twice", () => {
  const state = promptState("accepted");
  const filtered = state.reconfigure({
    plugins: [
      history(),
      new Plugin({
        filterTransaction: (transaction) => !transaction.doc.textContent.includes("blocked"),
      }),
    ],
  });
  assert.equal(previewPromptTransaction(filtered, filtered.tr.insertText("blocked", 1)), null);
  assert.equal(previewPromptTransaction(filtered, filtered.tr), null);
  const acceptedInput = filtered.tr.insertText("!", filtered.doc.content.size - 1);
  const candidate = previewPromptTransaction(filtered, acceptedInput);
  assert.ok(candidate);
  let current = filtered.apply(acceptedInput);
  assert.equal(current.doc.eq(candidate.doc), true);
  assert.equal(
    undo(current, (transaction) => {
      current = current.apply(transaction);
    }),
    true,
  );
  assert.equal(current.doc.textContent, "accepted");
  assert.equal(undo(current), false);
});

const capacityReferences = [
  {
    edgeId: "edge",
    nodeId: "image",
    type: "image" as const,
    title: "Image",
    number: 1,
    media: { id: "image", url: "https://img.berryon.art/image.png" },
  },
];

function capacityState(prompt = "") {
  return promptState(prompt).reconfigure({
    plugins: [
      history(),
      new Plugin({
        filterTransaction: (transaction) =>
          promptTransactionWithinCapacity(transaction, capacityReferences),
      }),
    ],
  });
}

test("capacity rejects ordinary @, paste and metadata bypasses at the full text limit", () => {
  let state = capacityState();
  const fullPrompt = "x".repeat(MAX_PROMPT_LENGTH);
  state = state.apply(closeHistory(state.tr).insertText(fullPrompt, 1));
  const end = state.doc.content.size - 1;
  for (const transaction of [
    state.tr.insertText("@", end),
    state.tr.insert(end, promptSchema.text("pasted")),
    state.tr.insertText("@", end).setMeta("preventUpdate", true).setMeta("addToHistory", false),
    state.tr.insert(end, promptSchema.nodes.nodeFlowReference.create({ nodeId: "image" })),
  ]) {
    assert.equal(state.applyTransaction(transaction).state, state);
  }
  assert.equal(state.doc.textContent, fullPrompt);
  assert.equal(
    undo(state, (transaction) => {
      state = state.apply(transaction);
    }),
    true,
  );
  assert.deepEqual(partsOf(state), []);
});

const assetSnapshot = {
  type: "asset" as const,
  assetId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  title: "原始资产标题",
  media: { url: "https://img.berryon.art/asset.png", width: 800, height: 600 },
  previewUrl: "https://img.berryon.art/asset-preview.png",
};

function assetNode(snapshot = assetSnapshot) {
  const { type: _type, ...attrs } = snapshot;
  return promptSchema.nodes[PROMPT_ASSET_NODE].create(attrs);
}

test("asset snapshots roundtrip independently with linked references, duplicates and optional preview", () => {
  const { previewUrl: _preview, ...withoutPreview } = assetSnapshot;
  const parts = [
    { type: "text" as const, text: "前文\n" },
    { type: "reference" as const, nodeId: "image" },
    { type: "text" as const, text: " " },
    assetSnapshot,
    { type: "text" as const, text: " 和 " },
    withoutPreview,
  ];
  const document = promptPartsToDocument("ignored", parts);
  const restored = JSON.parse(JSON.stringify(document));
  assert.deepEqual(documentToPromptParts(restored), parts);
  assert.equal(
    document.content?.[0].content?.filter((node) => node.type === PROMPT_ASSET_NODE).length,
    2,
  );
  const normalized = normalizePromptParts("", [assetSnapshot]);
  assert.notEqual(normalized[0], assetSnapshot);
  assert.notEqual((normalized[0] as typeof assetSnapshot).media, assetSnapshot.media);
  const longTitle = { ...assetSnapshot, title: "a".repeat(255) };
  assert.deepEqual(documentToPromptParts(promptPartsToDocument("", [longTitle])), [longTitle]);
});

test("asset snapshots reject invalid identity, media, optional preview, oversized titles and extra attrs", () => {
  for (const invalid of [
    { ...assetSnapshot, assetId: "not-a-uuid" },
    { ...assetSnapshot, title: "a".repeat(256) },
    { ...assetSnapshot, media: { url: "http://example.com/image.png" } },
    { ...assetSnapshot, media: { url: "https://example.com/image.png", width: 0 } },
    { ...assetSnapshot, previewUrl: "data:image/png;base64,forged" },
    { ...assetSnapshot, extra: true },
  ]) {
    assert.throws(() => normalizePromptParts("", [invalid]));
    const { type: _type, ...attrs } = invalid;
    assert.throws(() =>
      documentToPromptParts({
        type: "doc",
        content: [{ type: "paragraph", content: [{ type: PROMPT_ASSET_NODE, attrs }] }],
      }),
    );
  }
  const pasted = `<span data-prompt-asset="" data-asset-id="${assetSnapshot.assetId}">fake asset</span>`;
  assert.deepEqual(documentToPromptParts(promptPartsToDocument(pasted)), [
    { type: "text", text: pasted },
  ]);
});

test("asset atom deletion and undo restore the full independent snapshot", () => {
  let state = promptState("before ");
  const position = state.doc.content.size - 1;
  state = state.apply(
    closeHistory(state.tr)
      .insert(position, assetNode())
      .insertText(" ", position + 1),
  );
  state = state.apply(closeHistory(state.tr).insertText("after", state.doc.content.size - 1));
  const accepted = state.doc.toJSON();
  state = state.apply(closeHistory(state.tr).delete(position, position + 1));
  assert.deepEqual(partsOf(state), [{ type: "text", text: "before  after" }]);
  assert.equal(
    undo(state, (transaction) => {
      state = state.apply(transaction);
    }),
    true,
  );
  assert.deepEqual(state.doc.toJSON(), accepted);
  assert.deepEqual(partsOf(state), [
    { type: "text", text: "before " },
    assetSnapshot,
    { type: "text", text: " after" },
  ]);
});

test("asset insertion replaces AllSelection using ordinary @ history and rejected-commit undo", () => {
  for (const commit of [true, false]) {
    const fullPrompt = "x".repeat(MAX_PROMPT_LENGTH);
    let state = capacityState(fullPrompt);
    state = state.apply(state.tr.setSelection(new AllSelection(state.doc)));
    state = state.apply(state.tr.insertText("@").setTime(1000));
    assert.equal(state.doc.textContent, "@");
    const choose = state.tr.replaceWith(1, 2, [assetNode(), promptSchema.text(" ")]).setTime(1600);
    assert.ok(previewPromptTransaction(state, choose));
    if (commit) {
      state = state.apply(choose);
      assert.deepEqual(partsOf(state), [assetSnapshot, { type: "text", text: " " }]);
      assert.equal(
        undo(state, (transaction) => {
          state = state.apply(transaction);
        }),
        true,
      );
    }
    assert.equal(state.doc.textContent, "@");
    assert.equal(
      undo(state, (transaction) => {
        state = state.apply(transaction);
      }),
      true,
    );
    assert.equal(state.doc.textContent, fullPrompt);
  }
});

test("linked attachment cleanup preserves independent asset snapshots in the same prompt", () => {
  const state = promptState("", [
    { type: "text", text: "before " },
    { type: "reference", nodeId: "detached" },
    { type: "text", text: " " },
    assetSnapshot,
    { type: "text", text: " after" },
  ]);
  const incoming = promptPartsToDocument("", [
    { type: "text", text: "before " },
    assetSnapshot,
    { type: "text", text: " after" },
  ]);
  const synchronization = createPromptSyncTransaction(state, incoming);
  assert.ok(synchronization);
  assert.equal(synchronization.steps.length, 1);
  assert.deepEqual(partsOf(state.apply(synchronization)), documentToPromptParts(incoming));
});

test("plain-text paste creates paragraphs, while serialization distinguishes paragraph and hard break", () => {
  const state = promptState();
  const pasted = state.apply(
    state.tr.replaceSelection(createPromptPasteSlice(promptSchema, "Alpha\nBeta\n\nGamma")),
  );
  const parts = [{ type: "text" as const, text: "Alpha\n\nBeta\n\nGamma" }];
  assert.equal(pasted.doc.childCount, 3);
  assert.deepEqual(partsOf(pasted), parts);
  assert.deepEqual(partsOf(promptState("Alpha\nBeta")), [{ type: "text", text: "Alpha\nBeta" }]);
  const restored = promptPartsToDocument("", parts);
  assert.equal(createPromptSyncTransaction(pasted, restored), null);
  const reloaded = promptSchema.nodeFromJSON(restored);
  assert.equal(reloaded.childCount, 1);
  assert.equal(reloaded.firstChild?.content.childCount, 7);
  assert.deepEqual(documentToPromptParts(reloaded.toJSON()), parts);
});

test("open paste slice replaces selected text in context, preserves scrolling and undoes once", () => {
  let state = promptState("left OLD right");
  state = state.apply(state.tr.setSelection(TextSelection.create(state.doc, 6, 9)));
  const before = state;
  const transaction = closeHistory(state.tr)
    .replaceSelection(createPromptPasteSlice(promptSchema, "Alpha\nBeta"))
    .scrollIntoView();
  const candidate = previewPromptTransaction(state, transaction);
  assert.ok(candidate);
  assert.equal(transaction.scrolledIntoView, true);
  assert.equal(state, before);
  state = state.apply(transaction);
  assert.deepEqual(partsOf(state), [{ type: "text", text: "left Alpha\n\nBeta right" }]);
  assert.equal(state.selection.head, state.doc.content.size - 1 - " right".length);
  assert.equal(
    undo(state, (next) => {
      state = state.apply(next);
    }),
    true,
  );
  assert.equal(state.doc.eq(before.doc), true);
  assert.equal(state.selection.eq(before.selection), true);
  assert.equal(undo(state), false);
});

test("paste preserves literal HTML and validates serialized paragraph length with real filters", () => {
  const html = `<span data-prompt-asset="" data-asset-id="${assetSnapshot.assetId}">literal</span>`;
  let state = capacityState();
  state = state.apply(state.tr.replaceSelection(createPromptPasteSlice(promptSchema, html)));
  assert.deepEqual(partsOf(state), [{ type: "text", text: html }]);
  state = state.apply(state.tr.setSelection(new AllSelection(state.doc)));
  const accepted = `${"x".repeat(MAX_PROMPT_LENGTH - 3)}\r\nY`;
  const transaction = state.tr.replaceSelection(createPromptPasteSlice(promptSchema, accepted));
  const applied = state.applyTransaction(transaction);
  assert.ok(applied.transactions.includes(transaction));
  state = applied.state;
  const part = partsOf(state)[0];
  assert.ok(part.type === "text");
  assert.equal(part.text.length, MAX_PROMPT_LENGTH);
  const oversized = state.tr.insertText("z", state.doc.content.size - 1);
  assert.equal(state.applyTransaction(oversized).state, state);
  assert.throws(
    () => createPromptPasteSlice(promptSchema, `${"x".repeat(MAX_PROMPT_LENGTH - 2)}\nY`),
    /promptTooLong/,
  );
});
