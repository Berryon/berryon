import assert from "node:assert/strict";
import test from "node:test";
import {
  marketingVideoGenerateSchema,
  resolvePublicVideoInputTabs,
  VIDEO_MODEL_REGISTRY,
} from "@repo/shared";
import {
  buildCapabilityVideoRequest,
  clampVideoSelectionForModel,
  resolveVideoCapabilitySubmitBlock,
} from "./video-capability-request";

const refUrl = (name: string) =>
  `https://img.berryon.ai/users/user-1/marketing-tools/uploads/${name}`;

test("derives available input tabs purely from VIDEO_MODEL_REGISTRY capabilities", () => {
  assert.deepEqual(resolvePublicVideoInputTabs(VIDEO_MODEL_REGISTRY["seedance-2.5"]), ["text"]);
  assert.deepEqual(
    resolvePublicVideoInputTabs(VIDEO_MODEL_REGISTRY["veo-3.1-fast-generate-preview"]),
    ["text"],
  );
  assert.deepEqual(resolvePublicVideoInputTabs(VIDEO_MODEL_REGISTRY["seedance-2.0"]), [
    "text",
    "image",
    "reference",
  ]);
  assert.deepEqual(resolvePublicVideoInputTabs(VIDEO_MODEL_REGISTRY["grok-imagine-video-1.5"]), [
    "text",
    "reference",
  ]);
  assert.deepEqual(resolvePublicVideoInputTabs(VIDEO_MODEL_REGISTRY["magi-2"]), [
    "text",
    "image",
    "reference",
  ]);
});

test("clamps mode, duration, aspect ratio, and resolution cleanly across model switches", () => {
  // Switching from MAGI-2 (image mode, 20s, auto, 1080p) to Veo Fast (text-only, 4/6/8s, 16:9/9:16, no res)
  assert.deepEqual(
    clampVideoSelectionForModel("veo-3.1-fast-generate-preview", {
      aspectRatio: "auto",
      duration: 20,
      mode: "image",
      resolution: "1080p",
    }),
    {
      aspectRatio: "16:9",
      duration: 4,
      mode: "text",
      resolution: undefined,
    },
  );

  // Switching from MAGI-2 (image mode, 5s, 16:9, 1080p) to Seedance 2.0 preserves image mode, duration, ratio, resolution
  assert.deepEqual(
    clampVideoSelectionForModel("seedance-2.0", {
      aspectRatio: "16:9",
      duration: 5,
      mode: "image",
      resolution: "1080p",
    }),
    {
      aspectRatio: "16:9",
      duration: 5,
      mode: "image",
      resolution: "1080p",
    },
  );

  // Switching from Seedance 2.0 (21:9, text, 10s, 720p) to MAGI-2 keeps text, 10s, 21:9 and clamps resolution to 1080p
  assert.deepEqual(
    clampVideoSelectionForModel("magi-2", {
      aspectRatio: "21:9",
      duration: 10,
      mode: "text",
      resolution: "720p",
    }),
    {
      aspectRatio: "21:9",
      duration: 10,
      mode: "text",
      resolution: "1080p",
    },
  );
});

test("builds schema-valid start-end frame requests for non-MAGI-2 frame-capable models (Seedance 2.0)", () => {
  const state = {
    aspectRatio: "16:9" as const,
    audios: [],
    duration: 5,
    firstFrameUrl: refUrl("start.png"),
    generateAudio: true,
    images: [],
    lastFrameUrl: refUrl("end.png"),
    mode: "image" as const,
    model: "seedance-2.0" as const,
    prompt: "Smooth camera push into the sunlit workshop.",
    resolution: "720p" as const,
    uploading: false,
    videos: [],
  };
  assert.equal(resolveVideoCapabilitySubmitBlock(state), null);
  const body = buildCapabilityVideoRequest(state);
  assert.equal(body.videoInputMode, "start-end");
  assert.equal(body.startImage, refUrl("start.png"));
  assert.equal(body.endImage, refUrl("end.png"));
  assert.equal(marketingVideoGenerateSchema.safeParse(body).success, true);
});

test("blocks reference mode when required media is missing or clip duration exceeds 30s budget", () => {
  assert.equal(
    resolveVideoCapabilitySubmitBlock({
      aspectRatio: "16:9",
      audios: [],
      duration: 5,
      firstFrameUrl: null,
      images: [],
      lastFrameUrl: null,
      mode: "reference",
      model: "magi-2",
      prompt: "Follow @video1 motion",
      resolution: "1080p",
      uploading: false,
      videos: [],
    }),
    "reference",
  );

  assert.equal(
    resolveVideoCapabilitySubmitBlock({
      aspectRatio: "16:9",
      audios: [],
      duration: 5,
      firstFrameUrl: null,
      images: [],
      lastFrameUrl: null,
      mode: "reference",
      model: "magi-2",
      prompt: "Follow @video1 and @video2",
      resolution: "1080p",
      uploading: false,
      videos: [
        { seconds: 18, url: refUrl("v1.mp4") },
        { seconds: 15, url: refUrl("v2.mp4") },
      ],
    }),
    "clip-length",
  );
});
