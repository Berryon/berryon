import assert from "node:assert/strict";
import test from "node:test";
import {
  createNodeFlowDocument,
  IMAGE_MODEL_LIST,
  type NodeFlowDocument,
  type NodeFlowNode,
  quoteImageMicroUsd,
  quoteVideoMicroUsd,
  VIDEO_MODEL_LIST,
} from "@repo/shared";
import fc from "fast-check";
import { createNodeFlowNode, createNodeFlowRun } from "./node-flow";
import { createNodeFlowBatchQueue, nodeFlowBatchTotal } from "./node-flow-batch-queue";
import { checkNodeFlowGroupStep, planNodeFlowGroupExecution } from "./node-flow-group-execution";
import { previewNodeFlowRequest, quoteNodeFlowRequest } from "./node-flow-quote";
import { getNodeFlowVideoAspectRatios } from "./node-flow-video-settings";

function checkQuote(doc: NodeFlowDocument, shot: NodeFlowNode) {
  doc.nodes.push(shot, createNodeFlowNode("text", { x: 0, y: 0 }, { id: "note" }));
  doc.groups = [{ id: "g", title: "Group", color: "blue", nodeIds: [shot.id, "note"] }];
  const preview = previewNodeFlowRequest(doc, shot);
  const { request } = createNodeFlowRun(doc, shot.id, "11111111-1111-4111-8111-111111111111");
  const expected =
    request.kind === "image"
      ? quoteImageMicroUsd({
          ...request.input,
          modelId: request.input.model,
          referenceImageCount: request.input.referenceImages?.length ?? 0,
        }).microUsd
      : quoteVideoMicroUsd({
          modelId: request.input.model,
          duration: request.input.duration,
          resolution: request.input.resolution,
          referenceVideoSeconds: request.input.referenceVideoSeconds,
        }).microUsd;
  assert.equal(preview.microUsd, expected);
  assert.equal(quoteNodeFlowRequest(request), expected);
  if (request.kind === "video") {
    assert.equal(nodeFlowBatchTotal(createNodeFlowBatchQueue(doc, [shot.id], 0).entries), expected);
  }
  const plan = planNodeFlowGroupExecution(doc, "g");
  assert.equal(plan?.totalMicroUsd, expected);
  const step = plan.steps[0];
  assert.equal(step.microUsd, expected);
  assert.equal(checkNodeFlowGroupStep(doc, step), null);
  return step;
}

test("image estimates match submitted counts, quality, resolution and reference images", () => {
  for (const model of IMAGE_MODEL_LIST) {
    // Long-image requests need a separate layout that node drafts cannot express.
    if (model.longImage) continue;
    fc.assert(
      fc.property(
        fc.constantFrom(...model.supportedSizes),
        fc.constantFrom("low" as const, "medium" as const, "high" as const),
        fc.constantFrom(1 as const, 2 as const, 3 as const, 4 as const),
        fc.constantFrom(1024, 1536, 2048),
        fc.integer({ min: 0, max: Math.min(14, model.maxReferenceImages ?? 14) }),
        (imageSize, quality, count, size, references) => {
          const doc = createNodeFlowDocument();
          for (let i = 0; i < references; i++) {
            const id = `ref-${i}`;
            doc.nodes.push(
              createNodeFlowNode(
                "image",
                { x: 0, y: 0 },
                {
                  id,
                  media: { id, url: `https://img.berryon.ai/${id}.png` },
                },
              ),
            );
            doc.edges.push({ id, source: id, target: "shot" });
          }
          const shot = createNodeFlowNode(
            "image",
            { x: 0, y: 0 },
            {
              id: "shot",
              prompt: "Paint",
              count: model.supportsN && count <= model.maxImages && imageSize !== "8K" ? count : 1,
              image: {
                model: model.id,
                imageSize,
                aspectRatio: "1:1",
                ...(model.supportsQuality && { quality }),
                ...(model.supportsCustomDimensions && { width: size, height: size }),
                ...(model.supportsHd && {
                  midjourneyOptions: { hd: imageSize === "2K", raw: false, referenceStrength: 1 },
                }),
              },
            },
          );
          checkQuote(doc, shot);
        },
      ),
      { seed: 941, numRuns: 25 },
    );
  }
});

test("other video models match the submitted duration and resolution across all quote surfaces", () => {
  for (const model of VIDEO_MODEL_LIST) {
    if (model.id === "happywan" || model.id === "happywan-prime") continue;
    fc.assert(
      fc.property(
        fc.constantFrom(...model.supportedDurations),
        fc.constantFrom(...(model.supportedResolutions ?? [undefined])),
        fc.constantFrom(...getNodeFlowVideoAspectRatios(model.id, "text")),
        fc.boolean(),
        (duration, resolution, aspectRatio, audio) => {
          const shot = createNodeFlowNode(
            "video",
            { x: 0, y: 0 },
            {
              id: "shot",
              prompt: "Move",
              video: {
                model: model.id,
                mode: "text",
                duration,
                resolution,
                aspectRatio,
                ...(model.supportsAudio && { audio }),
              },
            },
          );
          checkQuote(createNodeFlowDocument(), shot);
        },
      ),
      { seed: 942, numRuns: 25 },
    );
  }
});

test("displayed video quotes match server pricing on the submitted input, including reference seconds", () => {
  fc.assert(
    fc.property(
      fc.constantFrom("happywan" as const, "happywan-prime" as const),
      fc.constantFrom("480p" as const, "720p" as const, "1080p" as const),
      fc.integer({ min: 2, max: 45 }),
      fc.array(fc.integer({ min: 20, max: 450 }), { maxLength: 10 }),
      fc.boolean(),
      (model, resolution, duration, clips, audio) => {
        const doc = createNodeFlowDocument();
        // Tenths stop just short of the 45s limit to avoid floating point overflow.
        let remaining = 449;
        for (const [index, tenths] of clips.entries()) {
          if (remaining < 20) break;
          const id = `ref-${index}`;
          const seconds = Math.min(tenths, remaining) / 10;
          remaining -= Math.min(tenths, remaining);
          doc.nodes.push(
            createNodeFlowNode(
              "video",
              { x: 0, y: 0 },
              { id, media: { id, url: `https://img.berryon.ai/${id}.mp4`, duration: seconds } },
            ),
          );
          doc.edges.push({ id, source: id, target: "shot" });
        }
        const shot = createNodeFlowNode(
          "video",
          { x: 0, y: 0 },
          {
            id: "shot",
            prompt: "Move",
            video: {
              model,
              resolution,
              duration,
              mode: clips.length ? "reference" : "text",
              aspectRatio: "16:9",
              audio,
            },
          },
        );
        const step = checkQuote(doc, shot);
        shot.draft.prompt = "A different shot";
        assert.equal(checkNodeFlowGroupStep(doc, step), "changed");
        if (clips.length) {
          doc.nodes.shift();
          doc.edges.shift();
          assert.equal(checkNodeFlowGroupStep(doc, step), "missing");
        }
      },
    ),
    { seed: 940, numRuns: 200 },
  );
});
