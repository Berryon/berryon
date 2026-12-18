import assert from "node:assert/strict";
import test from "node:test";
import {
  countVideoReferenceImages,
  createNodeFlowDocument,
  IMAGE_MODEL_LIST,
  IMAGE_MODEL_PRICING_MAP,
  type NodeFlowDocument,
  type NodeFlowNode,
  quoteImageMicroUsd,
  quoteVideoMicroUsd,
  VIDEO_MODEL_LIST,
  VIDEO_MODEL_PRICING_MAP,
} from "@repo/shared";
import fc from "fast-check";
import { createNodeFlowNode, createNodeFlowRun, getNodeFlowInputs } from "./node-flow";
import { createNodeFlowBatchQueue, nodeFlowBatchTotal } from "./node-flow-batch-queue";
import { checkNodeFlowGroupStep, planNodeFlowGroupExecution } from "./node-flow-group-execution";
import { videoModelQuote } from "./node-flow-model-quote";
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
          referenceImageCount: countVideoReferenceImages(request.input),
          referenceVideoSeconds: request.input.referenceVideoSeconds,
        }).microUsd;
  assert.ok(expected > 0);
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
    if (model.longImage || !IMAGE_MODEL_PRICING_MAP[model.id]) continue;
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
    if (
      !VIDEO_MODEL_PRICING_MAP[model.id] ||
      model.id === "happywan" ||
      model.id === "happywan-prime"
    )
      continue;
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

test("missing Cloud prices do not block self-host runs, group validation or batch restore", async (t) => {
  const { env } = await import("@/env");
  const { parseNodeFlowBatchQueueState, checkNodeFlowBatchWork } = await import(
    "./node-flow-batch-queue"
  );
  const original = env.VITE_SELF_HOST_MODE;
  const image = IMAGE_MODEL_PRICING_MAP["nano-banana-2.1"];
  const video = VIDEO_MODEL_PRICING_MAP.happywan;
  t.after(() => {
    env.VITE_SELF_HOST_MODE = original;
    IMAGE_MODEL_PRICING_MAP["nano-banana-2.1"] = image;
    VIDEO_MODEL_PRICING_MAP.happywan = video;
  });
  delete IMAGE_MODEL_PRICING_MAP["nano-banana-2.1"];
  delete VIDEO_MODEL_PRICING_MAP.happywan;
  const doc = createNodeFlowDocument();
  doc.nodes.push(
    createNodeFlowNode(
      "image",
      { x: 0, y: 0 },
      {
        id: "image",
        prompt: "paint",
        image: { model: "nano-banana-2.1", imageSize: "1K", aspectRatio: "auto" },
      },
    ),
    createNodeFlowNode(
      "video",
      { x: 400, y: 0 },
      {
        id: "video",
        prompt: "move",
        video: {
          model: "happywan",
          mode: "text",
          duration: 4,
          resolution: "720p",
          aspectRatio: "16:9",
        },
      },
    ),
  );
  doc.groups = [{ id: "g", title: "G", color: "blue", nodeIds: ["image", "video"] }];
  env.VITE_SELF_HOST_MODE = true;
  for (const node of doc.nodes) {
    const run = createNodeFlowRun(doc, node.id, "11111111-1111-4111-8111-111111111111");
    assert.equal(quoteNodeFlowRequest(run.request), 0);
    assert.equal(previewNodeFlowRequest(doc, node).microUsd, 0);
  }
  const plan = planNodeFlowGroupExecution(doc, "g", { billingEnabled: false });
  assert.equal(plan?.canRun, true);
  assert.deepEqual(plan.work, { images: 1, videos: 1, seconds: 4 });
  const queue = createNodeFlowBatchQueue(doc, ["video"], 0);
  assert.equal(queue.entries.length, 1);
  const restored = parseNodeFlowBatchQueueState(JSON.parse(JSON.stringify(queue)));
  assert.ok(restored);
  assert.equal(checkNodeFlowBatchWork(doc, restored.entries[0]), null);
  env.VITE_SELF_HOST_MODE = false;
  assert.equal(parseNodeFlowBatchQueueState(queue), null);
  assert.equal(planNodeFlowGroupExecution(doc, "g")?.canRun, false);
  assert.equal(createNodeFlowBatchQueue(doc, ["video"], 0).entries.length, 0);
  for (const node of doc.nodes) assert.throws(() => previewNodeFlowRequest(doc, node));
});

test("Muse picker, preview, batch, group and submission count fractional video inputs and exclude audio", () => {
  const doc = createNodeFlowDocument();
  const video = {
    model: "muse-video-2",
    resolution: "720p",
    mode: "reference",
    duration: 5,
    aspectRatio: "16:9",
  } as const;
  const shot = createNodeFlowNode("video", { x: 0, y: 0 }, { id: "shot", prompt: "Move", video });
  for (const [id, type, duration] of [
    ["a", "video", 4.125],
    ["b", "video", 5.25],
    ["c", "audio", 35],
  ] as const) {
    const media = {
      id,
      duration,
      url: `https://img.berryon.ai/${id}${type === "video" ? ".mp4" : ".mp3"}`,
    };
    doc.nodes.push(createNodeFlowNode(type, { x: 0, y: 0 }, { id, media }));
    doc.edges.push({ id, source: id, target: "shot" });
  }
  const step = checkQuote(doc, shot);
  assert.equal(step.microUsd, 14.375 * 96_000);
  assert.equal(videoModelQuote(video, getNodeFlowInputs(doc, shot.id), []), step.microUsd);
  const queue = createNodeFlowBatchQueue(doc, [shot.id], 0);
  const requotes = new Map([
    [shot.id, { signature: step.signature!, microUsd: 1_400_000, localMicroUsd: step.microUsd! }],
  ]);
  assert.equal(planNodeFlowGroupExecution(doc, "g", { requotes })?.totalMicroUsd, 1_400_000);
  doc.nodes[0].media!.duration = 5.125;
  assert.equal(checkNodeFlowGroupStep(doc, step), "changed");
  assert.equal(nodeFlowBatchTotal(queue.entries), 14.375 * 96_000);
  assert.equal(planNodeFlowGroupExecution(doc, "g", { requotes })?.totalMicroUsd, 15.375 * 96_000);
  assert.equal(videoModelQuote(video, getNodeFlowInputs(doc, shot.id), []), 15.375 * 96_000);
  doc.nodes[0].media!.duration = 3.99;
  assert.equal(videoModelQuote(video, getNodeFlowInputs(doc, shot.id), []), null);
  assert.throws(() => previewNodeFlowRequest(doc, shot), /museInvalidVideoDuration/);
  assert.equal(createNodeFlowBatchQueue(doc, [shot.id], 0).entries.length, 0);
});
