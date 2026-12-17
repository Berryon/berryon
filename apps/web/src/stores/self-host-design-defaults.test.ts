import assert from "node:assert/strict";
import test from "node:test";
import { getImageModelConfig, getVideoModelConfig } from "@repo/shared";
import { env } from "@/env";
import { installDomTestGlobals } from "@/lib/dom-test-setup";
import { DIRECT_GENERATION_PREFERENCES_STORAGE_KEY } from "./agent-direct-generation-preferences";

test("new self-host designs use the starter models and preserve existing projects", async (t) => {
  const dom = installDomTestGlobals();
  const original = env.VITE_SELF_HOST_MODE;
  t.after(() => {
    env.VITE_SELF_HOST_MODE = original;
    dom.restore();
  });
  env.VITE_SELF_HOST_MODE = true;
  const { createDefaultGenerationParams } = await import("@/lib/generation-params");
  const { useAgentStore } = await import("./use-agent-store");
  const { SELF_HOST_IMAGE_MODEL, selfHostVideoDraft } = await import("@/lib/video-starters");
  const params = createDefaultGenerationParams();
  const video = selfHostVideoDraft();
  assert.equal(params.currentModel.id, SELF_HOST_IMAGE_MODEL);
  assert.equal(params.imageSize, "1K");
  assert.equal(params.currentVideoModel.id, video.model);
  assert.equal(params.videoDuration, video.duration);
  const state = useAgentStore.getState;
  state().setDirectImageModel(getImageModelConfig("nano-banana-3"), "existing");
  state().setDirectVideoModel(getVideoModelConfig("veo-3.1-fast-generate-preview"), "existing");
  const stored = () =>
    globalThis.window.localStorage.getItem(DIRECT_GENERATION_PREFERENCES_STORAGE_KEY);
  const saved = stored();
  assert.ok(saved);
  state().hydrateDirectGenerationPreferences("new");
  state().hydrateAgentModelPreferences("new");
  assert.equal(state().directImageModel.id, SELF_HOST_IMAGE_MODEL);
  assert.equal(state().directImageSize, "1K");
  assert.equal(state().directVideoModel.id, video.model);
  assert.equal(state().directVideoDuration, video.duration);
  assert.equal(state().getChatGenerationOverrides(), undefined);
  assert.equal(stored(), saved);
  state().hydrateDirectGenerationPreferences("existing");
  assert.equal(state().directImageModel.id, "nano-banana-3");
  assert.equal(state().directVideoModel.id, "veo-3.1-fast-generate-preview");
});
