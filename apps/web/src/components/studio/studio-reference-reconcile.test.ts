import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { getStudioImageModel, getStudioVideoModel } from "./studio-models";
import {
  computeActiveComposerFailedMedia,
  computeActiveComposerUploading,
  formatImageReferenceReconcileNotice,
  reconcileImageReferencesForModel,
  reconcileVideoClipsForModel,
} from "./studio-reference-reconcile";

describe("studio-reference-reconcile", () => {
  it("keeps compatible pending PNG references when switching Kling Long Image from ecommerce to webpage", () => {
    const longImg = getStudioImageModel("kling-v4-long-image");
    const pngMeta = { width: 800, height: 800, mimeType: "image/png", fileSize: 1024 };
    const pendingItems = [
      { id: "r1", previewUrl: "blob:1", uploading: true, meta: pngMeta },
      { id: "r2", previewUrl: "blob:2", uploading: false, meta: pngMeta },
      { id: "r3", previewUrl: "blob:3", uploading: true, meta: pngMeta },
    ];
    const result = reconcileImageReferencesForModel(pendingItems, longImg, "webpage");
    assert.equal(result.maxRefs, 2);
    assert.deepEqual(
      result.kept.map((item) => item.id),
      ["r1", "r2"],
    );
    assert.deepEqual(
      result.droppedExcess.map((item) => item.id),
      ["r3"],
    );
    assert.equal(result.droppedIncompatible.length, 0);
  });

  it("preserves exact synchronous slot order while metadata probes are still in flight", () => {
    const longImg = getStudioImageModel("kling-v4-long-image");
    const probingItems = [
      { id: "First", previewUrl: "blob:1", uploading: true, probing: true, meta: undefined },
      { id: "Second", previewUrl: "blob:2", uploading: true, probing: true, meta: undefined },
      { id: "Third", previewUrl: "blob:3", uploading: true, probing: true, meta: undefined },
    ];
    const result = reconcileImageReferencesForModel(probingItems, longImg, "webpage");
    assert.deepEqual(
      result.kept.map((item) => item.id),
      ["First", "Second"],
    );
    assert.deepEqual(
      result.droppedExcess.map((item) => item.id),
      ["Third"],
    );
    assert.equal(result.droppedIncompatible.length, 0);
  });

  it("drops disguised WebP references while keeping valid PNG and JPEG references for Kling Long Image", () => {
    const longImg = getStudioImageModel("kling-v4-long-image");
    const items = [
      {
        id: "webp",
        previewUrl: "blob:w",
        uploading: true,
        meta: { width: 560, height: 560, mimeType: "image/webp", fileSize: 2048 },
      },
      {
        id: "png",
        previewUrl: "blob:p",
        uploading: true,
        meta: { width: 560, height: 560, mimeType: "image/png", fileSize: 2048 },
      },
      {
        id: "jpeg",
        previewUrl: "blob:j",
        uploading: false,
        meta: { width: 560, height: 560, mimeType: "image/jpeg", fileSize: 2048 },
      },
      {
        id: "missing",
        previewUrl: "blob:m",
        uploading: false,
        meta: undefined,
      },
    ];
    const result = reconcileImageReferencesForModel(items, longImg, "ecommerce");
    assert.deepEqual(
      result.kept.map((item) => item.id),
      ["png", "jpeg"],
    );
    assert.deepEqual(
      result.droppedIncompatible.map((item) => item.id),
      ["webp", "missing"],
    );
    assert.equal(result.droppedExcess.length, 0);
  });

  it("reports both incompatible and excess reference counts when switching Nano Banana 3 with mixed files to Kling webpage", () => {
    const longImg = getStudioImageModel("kling-v4-long-image");
    const pngMeta = { width: 800, height: 800, mimeType: "image/png", fileSize: 1024 };
    const webpMeta = { width: 800, height: 800, mimeType: "image/webp", fileSize: 1024 };
    const mixed = [
      { id: "w1", previewUrl: "blob:w1", uploading: false, meta: webpMeta },
      { id: "p1", previewUrl: "blob:p1", uploading: false, meta: pngMeta },
      { id: "p2", previewUrl: "blob:p2", uploading: false, meta: pngMeta },
      { id: "p3", previewUrl: "blob:p3", uploading: false, meta: pngMeta },
      { id: "p4", previewUrl: "blob:p4", uploading: false, meta: pngMeta },
      { id: "p5", previewUrl: "blob:p5", uploading: false, meta: pngMeta },
    ];
    const result = reconcileImageReferencesForModel(mixed, longImg, "webpage");
    assert.equal(result.maxRefs, 2);
    assert.equal(result.droppedIncompatible.length, 1);
    assert.equal(result.droppedExcess.length, 3);
    assert.deepEqual(
      result.kept.map((item) => item.id),
      ["p1", "p2"],
    );
    const zh = formatImageReferenceReconcileNotice({
      droppedIncompatibleCount: result.droppedIncompatible.length,
      droppedExcessCount: result.droppedExcess.length,
      maxRefs: result.maxRefs,
      modelShortName: longImg.shortName,
      isZh: true,
    });
    const en = formatImageReferenceReconcileNotice({
      droppedIncompatibleCount: result.droppedIncompatible.length,
      droppedExcessCount: result.droppedExcess.length,
      maxRefs: result.maxRefs,
      modelShortName: longImg.shortName,
      isZh: false,
    });
    assert.ok(zh?.includes("1") && zh?.includes("2") && zh?.includes("3"));
    assert.ok(en?.includes("1") && en?.includes("2") && en?.includes("3"));
  });

  it("reconciles video and audio clips against target model budgets without dropping compatible pending clips", () => {
    const magi = getStudioVideoModel("magi-2");
    const muse = getStudioVideoModel("muse-video-2");
    const clips = [
      { id: "c1", durationSeconds: 15, uploading: true },
      { id: "c2", durationSeconds: 15, uploading: false },
      { id: "c3", durationSeconds: 10, uploading: true },
    ];
    const forMagi = reconcileVideoClipsForModel(clips, magi, "video");
    assert.deepEqual(
      forMagi.kept.map((clip) => clip.id),
      ["c1", "c2"],
    );
    assert.deepEqual(
      forMagi.dropped.map((clip) => clip.id),
      ["c3"],
    );

    const probingClips = [
      { id: "p1", durationSeconds: 0, probing: true },
      { id: "p2", durationSeconds: 15, probing: false },
      { id: "p3", durationSeconds: 15, probing: false },
    ];
    const withProbing = reconcileVideoClipsForModel(probingClips, magi, "video");
    assert.deepEqual(
      withProbing.kept.map((clip) => clip.id),
      ["p1", "p2", "p3"],
    );

    const museLongClip = reconcileVideoClipsForModel(
      [{ id: "m1", durationSeconds: 2, uploading: true }],
      muse,
      "video",
    );
    assert.equal(museLongClip.kept.length, 0);
    assert.deepEqual(
      museLongClip.dropped.map((clip) => clip.id),
      ["m1"],
    );
  });

  it("isolates upload and failed blocking state strictly to the active composer kind and video mode", () => {
    const magi = getStudioVideoModel("magi-2");
    assert.equal(
      computeActiveComposerUploading({
        kind: "image",
        videoModel: magi,
        videoComposerMode: "reference",
        videoReferenceImages: [{ uploading: true }],
        imageReferenceImages: [{ uploading: false }],
        startFrame: { uploading: true },
        endFrame: { uploading: true },
        referenceVideos: [{ uploading: true }],
        referenceAudios: [{ uploading: true }],
      }),
      false,
    );
    assert.equal(
      computeActiveComposerUploading({
        kind: "video",
        videoModel: magi,
        videoComposerMode: "frames",
        videoReferenceImages: [{ uploading: true }],
        imageReferenceImages: [{ uploading: true }],
        startFrame: { uploading: false },
        endFrame: null,
        referenceVideos: [{ uploading: true }],
        referenceAudios: [{ uploading: true }],
      }),
      false,
    );
    assert.equal(
      computeActiveComposerFailedMedia({
        kind: "video",
        videoModel: magi,
        videoComposerMode: "frames",
        videoReferenceImages: [{ uploading: false, failed: true }],
        imageReferenceImages: [{ uploading: false, failed: true }],
        startFrame: { uploading: false, failed: false },
        endFrame: null,
        referenceVideos: [{ uploading: false, failed: true }],
        referenceAudios: [{ uploading: false, failed: true }],
      }),
      false,
    );
    assert.equal(
      computeActiveComposerUploading({
        kind: "video",
        videoModel: magi,
        videoComposerMode: "reference",
        videoReferenceImages: [{ uploading: false }],
        imageReferenceImages: [{ uploading: true }],
        startFrame: { uploading: true },
        endFrame: { uploading: true },
        referenceVideos: [],
        referenceAudios: [],
      }),
      false,
    );
    assert.equal(
      computeActiveComposerFailedMedia({
        kind: "video",
        videoModel: magi,
        videoComposerMode: "reference",
        videoReferenceImages: [{ uploading: false }],
        imageReferenceImages: [{ uploading: false, failed: true }],
        startFrame: { uploading: false, failed: true },
        endFrame: null,
        referenceVideos: [{ uploading: false, failed: true }],
        referenceAudios: [],
      }),
      true,
    );
  });
});
