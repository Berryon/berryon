import assert from "node:assert/strict";
import test from "node:test";
import type { GenerateImage, GenerationTaskSummary, InpaintImage } from "@repo/shared";
import type { Editor, TLImageShape } from "tldraw";
import {
  runStudioImageSubmission,
  runStudioInpaintSubmission,
  type StudioSubmissionDeps,
} from "./use-studio-task-submission";

const fakeTask = {
  id: "task-nb3-1",
  projectId: "proj-1",
  status: "queued",
  providerModel: "nano-banana-3",
} as unknown as GenerationTaskSummary;

const fakeShape = {
  id: "shape:img1",
  type: "image",
  props: { w: 800, h: 600, assetId: "asset:img1" },
  meta: {},
} as unknown as TLImageShape;

function createMockEditor(events: string[]): Editor {
  return {
    getAsset: () => ({ type: "image", props: { w: 1600, h: 1200, src: "https://cdn.test/a.png" } }),
    selectNone: () => events.push("select-none"),
  } as unknown as Editor;
}

test("runStudioInpaintSubmission uploads mask, submits NB3 inpaint, and binds placeholder", async () => {
  const events: string[] = [];
  const inpaintPayloads: InpaintImage[] = [];
  const deps: StudioSubmissionDeps = {
    promptFirstPurchase: async () => false,
    getActiveProjectId: () => "proj-1",
    uploadMask: async () => {
      events.push("upload-mask");
      return "https://cdn.test/mask.png";
    },
    submitInpaint: async (input) => {
      inpaintPayloads.push(input);
      events.push("submit-inpaint");
      return fakeTask;
    },
    submitImage: async () => fakeTask,
    upsertTask: () => events.push("upsert"),
    bindTask: (_task, shapeId) => events.push(`bind:${shapeId}`),
    createPlaceholder: () => {
      events.push("placeholder");
      return "shape:placeholder";
    },
    placePlaceholder: () => ({ x: 900, y: 300, anchorLeft: true }),
    requestSave: () => events.push("save"),
  };

  const ok = await runStudioInpaintSubmission(
    createMockEditor(events),
    "user-1",
    {
      projectId: "proj-1",
      sourceShape: fakeShape,
      originalImageUrl: "https://cdn.test/a.png",
      maskBlob: new Blob(["png"], { type: "image/png" }),
      prompt: "Make it gold",
      referenceImages: ["https://cdn.test/ref.png"],
    },
    deps,
  );

  assert.equal(ok, true);
  assert.deepEqual(events, [
    "upload-mask",
    "submit-inpaint",
    "upsert",
    "placeholder",
    "bind:shape:placeholder",
    "save",
    "select-none",
  ]);
  assert.deepEqual(inpaintPayloads[0], {
    projectId: "proj-1",
    imageData: "https://cdn.test/a.png",
    maskData: "https://cdn.test/mask.png",
    prompt: "Make it gold",
    referenceImages: ["https://cdn.test/ref.png"],
  });
});

test("runStudioImageSubmission submits Nano Banana 3 transparent extraction and binds placeholder", async () => {
  const events: string[] = [];
  const imagePayloads: GenerateImage[] = [];
  const deps: StudioSubmissionDeps = {
    promptFirstPurchase: async () => false,
    getActiveProjectId: () => "proj-1",
    uploadMask: async () => "",
    submitInpaint: async () => fakeTask,
    submitImage: async (input) => {
      imagePayloads.push(input);
      events.push("submit-image");
      return fakeTask;
    },
    upsertTask: () => events.push("upsert"),
    bindTask: (_task, shapeId) => events.push(`bind:${shapeId}`),
    createPlaceholder: () => {
      events.push("placeholder");
      return "shape:extract";
    },
    placePlaceholder: () => ({ x: 900, y: 300, anchorLeft: true }),
    requestSave: () => events.push("save"),
  };

  const ok = await runStudioImageSubmission(
    createMockEditor(events),
    "user-1",
    {
      projectId: "proj-1",
      sourceShape: fakeShape,
      originalImageUrl: "https://cdn.test/a.png",
      prompt: "Isolate ceramic mug",
      background: "transparent",
    },
    deps,
  );

  assert.equal(ok, true);
  assert.equal(imagePayloads[0].model, "nano-banana-3");
  assert.equal(imagePayloads[0].background, "transparent");
  assert.equal(imagePayloads[0].aspectRatio, "4:3");
  assert.equal(imagePayloads[0].imageSize, "2K");
  assert.deepEqual(imagePayloads[0].referenceImages, ["https://cdn.test/a.png"]);
  assert.deepEqual(events, [
    "submit-image",
    "placeholder",
    "bind:shape:extract",
    "save",
    "select-none",
  ]);
});

test("submission aborts cleanly when first-purchase prompt intercepts", async () => {
  const events: string[] = [];
  const deps: StudioSubmissionDeps = {
    promptFirstPurchase: async () => true,
    getActiveProjectId: () => "proj-1",
    uploadMask: async () => {
      events.push("upload-mask");
      return "";
    },
    submitInpaint: async () => fakeTask,
    submitImage: async () => fakeTask,
    upsertTask: () => {},
    bindTask: () => {},
    createPlaceholder: () => "shape:p",
    placePlaceholder: () => ({ x: 0, y: 0, anchorLeft: true }),
    requestSave: () => {},
  };

  const ok = await runStudioInpaintSubmission(
    createMockEditor(events),
    "user-1",
    {
      projectId: "proj-1",
      sourceShape: fakeShape,
      originalImageUrl: "https://cdn.test/a.png",
      maskBlob: new Blob(["png"]),
      prompt: "Remove object",
    },
    deps,
  );
  assert.equal(ok, false);
  assert.deepEqual(events, []);
});
