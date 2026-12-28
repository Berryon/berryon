import assert from "node:assert/strict";
import test from "node:test";
import { quoteFixedOperationMicroUsd } from "@repo/shared";
import { buildExpandGeometry } from "@/components/canvas/image-expand-utils";
import { buildImageEdit, buildVideoEdit } from "./node-flow-media-requests";

test("manual and Agent edits share defaults, caps and self-host behavior", () => {
  const base = { projectId: crypto.randomUUID(), imageData: "https://cdn.berryon.ai/image.png" };
  const geometry = buildExpandGeometry({ width: 640, height: 480 }, "original", "1.5");
  for (const billingEnabled of [false, true]) {
    const request = buildImageEdit({
      operation: "remove-background",
      base,
      geometry,
      prompt: "",
      billingEnabled,
    });
    assert.deepEqual(request, {
      kind: "image-edit",
      operation: "remove-background",
      input: base,
      approvedMicroUsd: billingEnabled
        ? quoteFixedOperationMicroUsd("background-remove").microUsd
        : 0,
    });
  }
  const choice = {
    input: {
      tool: "extend",
      projectId: base.projectId,
      model: "happywan",
      seconds: 5,
      prompt: "Continue naturally.",
      videoUrl: "https://cdn.berryon.ai/v.mp4",
      inputWidth: 640,
      inputHeight: 480,
      frames: 96,
      inputDuration: 4,
      resolution: "720p",
    },
    approvedMicroUsd: 50000,
  } as const;
  assert.deepEqual(buildVideoEdit(choice, " "), { kind: "video-edit", ...choice });
  assert.equal(buildVideoEdit(choice, "  sunset ").input.prompt, "sunset");
});
