import assert from "node:assert/strict";
import test from "node:test";
import { createNodeFlowDocument, quoteVideoMicroUsd } from "@repo/shared";
import fc from "fast-check";
import { createNodeFlowNode, createNodeFlowRun } from "./node-flow";
import { createNodeFlowBatchQueue, nodeFlowBatchTotal } from "./node-flow-batch-queue";
import { checkNodeFlowGroupStep, planNodeFlowGroupExecution } from "./node-flow-group-execution";
import { quoteNodeFlowVideo } from "./node-flow-video-settings";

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
        doc.nodes.push(
          createNodeFlowNode(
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
          ),
        );
        doc.nodes.push(createNodeFlowNode("text", { x: 0, y: 0 }, { id: "note" }));
        doc.groups = [{ id: "g", title: "Group", color: "blue", nodeIds: ["shot", "note"] }];
        const { request } = createNodeFlowRun(doc, "shot", "11111111-1111-4111-8111-111111111111");
        assert.equal(request.kind, "video");
        const input = request.input;
        const expected = quoteVideoMicroUsd({
          modelId: input.model,
          duration: input.duration,
          resolution: input.resolution,
          referenceVideoSeconds: input.referenceVideoSeconds,
        }).microUsd;
        assert.equal(quoteNodeFlowVideo(input), expected);
        assert.equal(
          nodeFlowBatchTotal(createNodeFlowBatchQueue(doc, ["shot"], 0).entries),
          expected,
        );
        const plan = planNodeFlowGroupExecution(doc, "g");
        assert.equal(plan?.totalMicroUsd, expected);
        const step = plan.steps[0];
        assert.equal(step.microUsd, expected);
        assert.equal(checkNodeFlowGroupStep(doc, step), null);
        const shot = doc.nodes.find((node) => node.id === "shot")!;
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
