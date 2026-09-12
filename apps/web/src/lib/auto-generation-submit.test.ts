import assert from "node:assert/strict";
import test from "node:test";
import { serializeComposerDocument } from "../components/canvas/chat-composer-document";
import {
  extractGenerationPrompt,
  extractGenerationReferenceUrls,
} from "../components/canvas/chat-generation-prompt";
import { useAgentStore } from "../stores/use-agent-store";
import {
  createHomeComposerDocument,
  restoreHomeGenerationPreferences,
} from "./auto-generation-submit";
import { createDefaultGenerationParams, createPendingGenerationDraft } from "./generation-params";

test("homepage draft restores text, references and settings into the shared composer", () => {
  const params = {
    ...createDefaultGenerationParams(),
    mediaMode: "video" as const,
    videoInputMode: "start-end" as const,
    width: 1536,
    height: 1024,
  };
  const draft = createPendingGenerationDraft("完整 prompt\nsecond line", params, {
    referenceImages: ["https://example.com/a.png", "https://example.com/b.png"],
  });
  const snapshot = createHomeComposerDocument(draft, (index) => `Image ${index}`);
  assert.deepEqual(
    serializeComposerDocument(JSON.parse(JSON.stringify(snapshot.editorJson))),
    snapshot,
  );
  assert.equal(extractGenerationPrompt(snapshot.content).trim(), draft.prompt);
  assert.deepEqual(extractGenerationReferenceUrls(snapshot.references), draft.referenceImages);
  restoreHomeGenerationPreferences("p", draft);
  const state = useAgentStore.getState();
  assert.equal(state.chatComposerMode, "generate-video");
  assert.equal(state.directVideoInputMode, "start-end");
  assert.equal(state.directImageWidth, 1536);
  assert.equal(state.directVideoModel.id, params.currentVideoModel.id);
});

test("late history hydration preserves locally submitted content", () => {
  const store = useAgentStore.getState();
  store.setActiveProject("p");
  store.clearHistory();
  const id = store.addMessage("user", "new prompt", "image");
  store.hydrateMessages("p", []);
  assert.equal(useAgentStore.getState().chatHistory[0]?.id, id);
});

test("Agent Skill startup restores the capsule and mode without changing direct preferences", () => {
  const draft = {
    ...createPendingGenerationDraft("", createDefaultGenerationParams(), {
      referenceImages: ["https://example.com/source.png"],
    }),
    mode: "agent" as const,
    skill: { skillId: "photo-to-crayon", title: "Crayon" },
  };
  const before = useAgentStore.getState().directVideoInputMode;
  const snapshot = createHomeComposerDocument(draft, (index) => `Image ${index}`);
  assert.deepEqual(snapshot.skill, draft.skill);
  assert.equal(snapshot.content[0]?.type, "skill");
  restoreHomeGenerationPreferences("agent-startup", draft);
  assert.equal(useAgentStore.getState().chatComposerMode, "agent");
  assert.equal(useAgentStore.getState().directVideoInputMode, before);
});
