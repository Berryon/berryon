import assert from "node:assert/strict";
import test from "node:test";
import { DEFAULT_MODEL, DEFAULT_VIDEO_MODEL, IMAGE_MODELS } from "./ai-store-constants";
import { useAgentStore } from "./use-agent-store";

test("useAgentStore resets direct generation defaults for a project without preferences", () => {
  const secondImageModel = IMAGE_MODELS[1];
  assert.ok(secondImageModel);

  useAgentStore.getState().setDirectImageModel(secondImageModel, null);
  assert.equal(useAgentStore.getState().directImageModel.id, secondImageModel.id);

  useAgentStore.getState().hydrateDirectGenerationPreferences("project-without-preferences");

  const state = useAgentStore.getState();
  assert.equal(state.directImageModel.id, DEFAULT_MODEL.id);
  assert.equal(state.directVideoModel.id, DEFAULT_VIDEO_MODEL.id);
});
