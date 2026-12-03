import assert from "node:assert/strict";
import test from "node:test";
import { serializeComposerDocument } from "@/components/canvas/chat-composer-document";
import {
  type AgentAppendSnapshot,
  applyAppendSteeringReceipt,
  createAppendItem,
  editAppendItem,
  enqueueAppendSnapshot,
  hasUnresolvedAppendInput,
  hydrateAppendQueue,
  normalizeAppendSnapshot,
  updateAppendQueue,
  useAgentAppendQueue,
} from "./agent-append-queue";

const owner = { userId: "user-a", projectId: "00000000-0000-4000-8000-000000000001" };
const runId = "00000000-0000-4000-8000-000000000002";
const inputId = "00000000-0000-4000-8000-000000000003";
const userMessageId = "00000000-0000-4000-8000-000000000004";
const snapshot = (text = "first"): AgentAppendSnapshot => ({
  document: serializeComposerDocument({
    type: "doc",
    content: [
      {
        type: "paragraph",
        content: [
          { type: "text", text },
          {
            type: "composerReference",
            attrs: {
              id: "photo",
              url: "https://cdn.example.com/a.png",
              label: "Photo",
              uploadState: "ready",
            },
          },
          {
            type: "composerSkill",
            attrs: { skillId: "photo-to-crayon", title: "Test", version: "recipe-v1" },
          },
        ],
      },
    ],
  }),
  moodboardId: null,
});
function start() {
  hydrateAppendQueue(null);
  const storage = new Map<string, string>();
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
    },
  });
  hydrateAppendQueue(owner);
  return storage;
}

test("queue retains immutable ordered documents, caps three, and preserves caller draft", () => {
  start();
  const draft = snapshot();
  const before = structuredClone(draft);
  for (const text of ["first", "second", "third"])
    assert.ok(enqueueAppendSnapshot(owner, snapshot(text)));
  assert.equal(enqueueAppendSnapshot(owner, draft), null);
  assert.deepEqual(draft, before);
  assert.deepEqual(
    useAgentAppendQueue
      .getState()
      .items.map((item) => item.snapshot.document.content.map((segment) => segment.type)),
    [
      ["text", "references", "skill"],
      ["text", "references", "skill"],
      ["text", "references", "skill"],
    ],
  );
  draft.document.editorJson.content![0].content![0].text = "new typing";
  assert.equal(useAgentAppendQueue.getState().items[0].snapshot.document.content[0].type, "text");
  assert.equal(
    useAgentAppendQueue.getState().items[0].snapshot.document.text.startsWith("first"),
    true,
  );
});

test("reload and owner switches restore paused without leaking another account", () => {
  start();
  const item = enqueueAppendSnapshot(owner, snapshot())!;
  updateAppendQueue(owner, (state) => ({ ...state, items: [{ ...item, status: "sending" }] }));
  hydrateAppendQueue({ ...owner, userId: "user-b" });
  assert.equal(useAgentAppendQueue.getState().items.length, 0);
  assert.equal(
    updateAppendQueue(owner, (state) => ({ ...state, items: [] })),
    false,
  );
  hydrateAppendQueue(owner);
  assert.equal(useAgentAppendQueue.getState().items[0].clientSubmissionId, item.clientSubmissionId);
  assert.equal(useAgentAppendQueue.getState().items[0].status, "uncertain");
  assert.equal(
    useAgentAppendQueue.getState().items[0].snapshot.document.skill?.version,
    "recipe-v1",
  );
  assert.equal(useAgentAppendQueue.getState().pauseReason, "reloaded");
});

test("storage rejects wrong ownership, malformed content, and pending blob uploads", () => {
  const storage = start();
  enqueueAppendSnapshot(owner, snapshot());
  const [key, raw] = [...storage][0];
  hydrateAppendQueue(null);
  storage.set(key, JSON.stringify({ ...JSON.parse(raw), owner: { ...owner, userId: "other" } }));
  hydrateAppendQueue(owner);
  assert.equal(useAgentAppendQueue.getState().items.length, 0);
  const uploading = snapshot();
  const attrs = uploading.document.editorJson.content![0].content![1].attrs!;
  attrs.url = "blob:local";
  attrs.uploadState = "uploading";
  assert.equal(normalizeAppendSnapshot(uploading), null);
  const bad = snapshot();
  bad.document.editorJson.content![0].content![1].attrs!.url =
    "https://user:password@example.com/a.png";
  assert.equal(normalizeAppendSnapshot(bad), null);
});

test("inline edit preserves atoms and identity changes only before submission", () => {
  start();
  const item = enqueueAppendSnapshot(owner, snapshot())!;
  const edited = snapshot("edited").document;
  assert.equal(editAppendItem(owner, item.id, edited), true);
  const saved = useAgentAppendQueue.getState().items[0];
  assert.notEqual(saved.clientSubmissionId, item.clientSubmissionId);
  const invalid = snapshot("bad").document;
  invalid.editorJson.content![0].content!.reverse();
  assert.equal(editAppendItem(owner, item.id, invalid), false);
  updateAppendQueue(owner, (state) => ({ ...state, items: [{ ...saved, status: "uncertain" }] }));
  assert.equal(editAppendItem(owner, item.id, edited), false);
});

test("SSE application owns its receipt and cannot apply another run or project", () => {
  start();
  const item = createAppendItem(snapshot());
  updateAppendQueue(owner, (state) => ({
    ...state,
    pendingSteers: [{ ...item, runId, status: "sending" }],
  }));
  const receipt = { clientSubmissionId: item.clientSubmissionId, inputId, userMessageId };
  applyAppendSteeringReceipt("other", runId, receipt);
  assert.equal(useAgentAppendQueue.getState().pendingSteers[0].status, "sending");
  applyAppendSteeringReceipt(owner.projectId, runId, receipt);
  assert.equal(useAgentAppendQueue.getState().pendingSteers[0].status, "applied");
  hydrateAppendQueue(null);
  hydrateAppendQueue(owner);
  assert.equal(useAgentAppendQueue.getState().pendingSteers[0].status, "applied");
  assert.equal(useAgentAppendQueue.getState().pendingSteers[0].userMessageId, userMessageId);
  assert.equal(useAgentAppendQueue.getState().pauseReason, "reloaded");
});

test("an unacknowledged current submission reserves a recovery slot", () => {
  start();
  const item = createAppendItem(snapshot());
  updateAppendQueue(owner, (state) => ({ ...state, activeSubmission: item }));
  assert.ok(enqueueAppendSnapshot(owner, snapshot("second")));
  assert.ok(enqueueAppendSnapshot(owner, snapshot("third")));
  assert.equal(enqueueAppendSnapshot(owner, snapshot("fourth")), null);
  updateAppendQueue(owner, (state) => ({
    ...state,
    activeSubmission: { ...item, accepted: true, runId },
  }));
  assert.ok(enqueueAppendSnapshot(owner, snapshot("fourth")));
  assert.equal(hasUnresolvedAppendInput(owner, item.snapshot.document.content), true);
  assert.equal(
    hasUnresolvedAppendInput({ ...owner, userId: "other" }, item.snapshot.document.content),
    false,
  );
});

test("a captured home submission keeps its identity through reload and loses its quote after editing", () => {
  start();
  const homeSubmission = {
    clientSubmissionId: crypto.randomUUID(),
    catalogVersion: "v2",
    roleBindings: { subject: ["lamp"] },
    quoteToken: "approved",
  };
  const item = enqueueAppendSnapshot(owner, { ...snapshot(), homeSubmission })!;
  assert.equal(item.clientSubmissionId, homeSubmission.clientSubmissionId);
  hydrateAppendQueue(null);
  hydrateAppendQueue(owner);
  assert.deepEqual(useAgentAppendQueue.getState().items[0].snapshot.homeSubmission, homeSubmission);
  assert.equal(editAppendItem(owner, item.id, snapshot("new brief").document), true);
  const edited = useAgentAppendQueue.getState().items[0];
  assert.equal(edited.snapshot.homeSubmission, undefined);
  assert.notEqual(edited.clientSubmissionId, item.clientSubmissionId);
});
