import assert from "node:assert/strict";
import test from "node:test";
import type { GenerateImage, GenerationTaskSummary, InpaintImage } from "@repo/shared";
import type { Editor, TLImageShape } from "tldraw";
import {
  createStudioSubmissionMutex,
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
  props: { w: 400, h: 400, assetId: "asset:img1" },
  meta: {},
} as unknown as TLImageShape;

function createMockEditor(events: string[], shapePresent = true): Editor {
  return {
    getShapePageTransform: () => ({ rotation: () => 0 }),
    getCurrentPageId: () => "page:one",
    getAncestorPageId: () => "page:one",
    getShape: () => (shapePresent ? fakeShape : undefined),
    getAsset: () => ({ type: "image", props: { w: 1600, h: 1200, src: "https://cdn.test/a.png" } }),
    selectNone: () => events.push("select-none"),
  } as unknown as Editor;
}

test("runStudioInpaintSubmission builds mask, uploads, submits NB3 inpaint, and uses natural asset aspectRatio", async () => {
  const events: string[] = [];
  const inpaintPayloads: InpaintImage[] = [];
  const placeholderAspectRatios: string[] = [];
  const placeholderModelNames: string[] = [];
  const deps: StudioSubmissionDeps = {
    promptFirstPurchase: async () => false,
    getActiveProjectId: () => "proj-1",
    uploadMask: async () => {
      events.push("upload-mask");
      return "https://cdn.test/mask.png";
    },
    submitInpaint: async (input, approval) => {
      assert.equal(approval, 77_000);
      assert.ok(!("approvedMicroUsd" in input));
      inpaintPayloads.push(input);
      events.push("submit-inpaint");
      return fakeTask;
    },
    submitImage: async () => fakeTask,
    upsertTask: () => events.push("upsert"),
    bindTask: (_task, shapeId) => events.push(`bind:${shapeId}`),
    createPlaceholder: (_editor, params) => {
      placeholderAspectRatios.push(params.aspectRatio);
      placeholderModelNames.push(params.modelName);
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
      buildMask: async () => new Blob(["png"], { type: "image/png" }),
      approvedMicroUsd: 77_000,
      prompt: "Make it gold",
      referenceImages: ["https://cdn.test/ref.png"],
    },
    deps,
  );

  assert.equal(ok, true);
  // Uses natural asset dimensions (1600:1200) rather than display props (400:400)
  assert.deepEqual(placeholderAspectRatios, ["1600:1200"]);
  assert.deepEqual(placeholderModelNames, ["Studio edit"]);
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

test("rapid concurrent submitStudioInpaint calls while buildMask is pending trigger only ONE upload and ONE submit", async () => {
  let resolveMask!: (blob: Blob) => void;
  let buildCalls = 0;
  let uploadCalls = 0;
  let submitCalls = 0;
  const events: string[] = [];

  const deps: StudioSubmissionDeps = {
    promptFirstPurchase: async () => false,
    getActiveProjectId: () => "proj-1",
    uploadMask: async () => {
      uploadCalls += 1;
      return "https://cdn.test/mask.png";
    },
    submitInpaint: async () => {
      submitCalls += 1;
      return fakeTask;
    },
    submitImage: async () => fakeTask,
    upsertTask: () => {},
    bindTask: () => {},
    createPlaceholder: () => "shape:placeholder",
    placePlaceholder: () => ({ x: 0, y: 0, anchorLeft: true }),
    requestSave: () => {},
  };

  const mutex = createStudioSubmissionMutex(createMockEditor(events), () => "user-1", deps);
  const input = {
    projectId: "proj-1",
    sourceShape: fakeShape,
    originalImageUrl: "https://cdn.test/a.png",
    buildMask: () => {
      buildCalls += 1;
      return new Promise<Blob>((resolve) => {
        resolveMask = resolve;
      });
    },
    prompt: "Double enter test",
  };

  const first = mutex.submitStudioInpaint(input);
  const second = mutex.submitStudioInpaint(input);
  // Let promptFirstPurchase microtask settle so buildMask is now pending
  await Promise.resolve();
  await Promise.resolve();
  resolveMask(new Blob(["png"], { type: "image/png" }));

  const [res1, res2] = await Promise.all([first, second]);
  assert.equal(res1, true);
  assert.equal(res2, false);
  assert.equal(buildCalls, 1);
  assert.equal(uploadCalls, 1);
  assert.equal(submitCalls, 1);
});

test("post-await guard skips placeholder creation if project or page changed or source was deleted", async () => {
  const events: string[] = [];
  let activeProject = "proj-1";
  let shapeExists = true;
  let pageId = "page:one";
  let switchPage = false;
  const editor = {
    getShapePageTransform: () => ({ rotation: () => 0 }),
    getCurrentPageId: () => pageId,
    getAncestorPageId: () => "page:one",
    getShape: () => (shapeExists ? fakeShape : undefined),
    getAsset: () => ({ type: "image", props: { w: 1600, h: 1200, src: "https://cdn.test/a.png" } }),
    selectNone: () => events.push("select-none"),
  } as unknown as Editor;

  const deps: StudioSubmissionDeps = {
    promptFirstPurchase: async () => false,
    getActiveProjectId: () => activeProject,
    uploadMask: async () => "https://cdn.test/mask.png",
    submitInpaint: async () => {
      if (switchPage) pageId = "page:two";
      else activeProject = "proj-other";
      return fakeTask;
    },
    submitImage: async () => {
      shapeExists = false;
      return fakeTask;
    },
    upsertTask: () => events.push("upsert"),
    bindTask: () => events.push("bind"),
    createPlaceholder: () => {
      events.push("placeholder");
      return "shape:p";
    },
    placePlaceholder: () => ({ x: 0, y: 0, anchorLeft: true }),
    requestSave: () => events.push("save"),
  };

  const inpaintResult = await runStudioInpaintSubmission(
    editor,
    "user-1",
    {
      projectId: "proj-1",
      sourceShape: fakeShape,
      originalImageUrl: "https://cdn.test/a.png",
      buildMask: async () => new Blob(["png"]),
      prompt: "Edit",
    },
    deps,
  );
  assert.equal(inpaintResult, false);
  assert.deepEqual(events, ["upsert"]);

  events.length = 0;
  activeProject = "proj-1";
  switchPage = true;
  const pageResult = await runStudioInpaintSubmission(
    editor,
    "user-1",
    {
      projectId: "proj-1",
      sourceShape: fakeShape,
      originalImageUrl: "https://cdn.test/a.png",
      buildMask: async () => new Blob(["png"]),
      prompt: "Edit",
    },
    deps,
  );
  assert.equal(pageResult, false);
  assert.deepEqual(events, ["upsert"]);
  events.length = 0;
  pageId = "page:one";
  const imageResult = await runStudioImageSubmission(
    editor,
    "user-1",
    {
      projectId: "proj-1",
      sourceShape: fakeShape,
      originalImageUrl: "https://cdn.test/a.png",
      prompt: "Extract",
    },
    deps,
  );
  assert.equal(imageResult, false);
  assert.deepEqual(events, []);
});

test("runStudioImageSubmission submits Nano Banana 3 transparent extraction with prepared reference crop", async () => {
  const events: string[] = [];
  const imagePayloads: GenerateImage[] = [];
  const placeholderModelNames: string[] = [];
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
    createPlaceholder: (_editor, params) => {
      placeholderModelNames.push(params.modelName);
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
      prepareReferenceImages: async () => ["https://cdn.test/crop.png"],
    },
    deps,
  );

  assert.equal(ok, true);
  assert.deepEqual(placeholderModelNames, ["Studio edit"]);
  assert.equal(imagePayloads[0].model, "nano-banana-3");
  assert.equal(imagePayloads[0].background, "transparent");
  assert.equal(imagePayloads[0].aspectRatio, "4:3");
  assert.equal(imagePayloads[0].imageSize, "2K");
  assert.deepEqual(imagePayloads[0].referenceImages, [
    "https://cdn.test/a.png",
    "https://cdn.test/crop.png",
  ]);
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
      buildMask: async () => new Blob(["png"]),
      prompt: "Remove object",
    },
    deps,
  );
  assert.equal(ok, false);
  assert.deepEqual(events, []);
});

test("a rotation while preparing a mask cancels before upload or paid submission", async () => {
  const events: string[] = [];
  const unexpected = () => assert.fail("submission continued after rotation");
  let rotation = 0;
  const editor = {
    ...createMockEditor(events),
    getShapePageTransform: () => ({ rotation: () => rotation }),
  } as unknown as Editor;
  const submitted = await runStudioInpaintSubmission(
    editor,
    "user-1",
    {
      projectId: "proj-1",
      sourceShape: fakeShape,
      originalImageUrl: "https://cdn.test/a.png",
      prompt: "Erase",
      buildMask: async () => {
        events.push("build-mask");
        rotation = Math.PI / 2;
        return new Blob(["png"]);
      },
    },
    {
      getActiveProjectId: () => "proj-1",
      promptFirstPurchase: async () => false,
      uploadMask: unexpected,
      submitInpaint: unexpected,
      submitImage: unexpected,
      upsertTask: unexpected,
      bindTask: unexpected,
      createPlaceholder: unexpected,
      placePlaceholder: unexpected,
      requestSave: unexpected,
    },
  );
  assert.equal(submitted, false);
  assert.deepEqual(events, ["build-mask"]);
});
