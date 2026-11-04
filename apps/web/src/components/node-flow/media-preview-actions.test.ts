import assert from "node:assert/strict";
import test from "node:test";
import {
  createNodeFlowDocument,
  generateImageSchema,
  type NodeFlowDocument,
  type NodeFlowNode,
  type NodeFlowRunRecord,
} from "@repo/shared";
import { getNodeFlowPreviewApplyAction } from "./media-preview-actions";

function fixture(): NodeFlowDocument {
  const runs: NodeFlowRunRecord[] = ["old", "current"].map((id) => ({
    id,
    nodeId: "owner",
    inputs: [],
    taskId: null,
    status: "succeeded",
    error: null,
    request: {
      kind: "image",
      input: generateImageSchema.parse({
        projectId: "00000000-0000-4000-8000-000000000001",
        prompt: id,
      }),
    },
    results: [{ mediaId: id, mediaType: "image", url: `https://example.com/${id}.png` }],
  }));
  const node: NodeFlowNode = {
    id: "owner",
    type: "image",
    title: "Image",
    position: { x: 0, y: 0 },
    draft: { prompt: "current", count: 1 },
    media: { id: "current", url: runs[1].results[0].url },
    origin: { runId: "current", mediaId: "current" },
    resultPreview: { runId: "old", mediaId: "old" },
    resultHistory: runs.map((run) => ({ runId: run.id, mediaIds: [run.id] })),
  };
  return { ...createNodeFlowDocument(), nodes: [node], runs };
}

test("Apply copies the displayed historical result without committing or closing its preview", () => {
  const document = fixture();
  const before = JSON.stringify(document);
  const calls: string[][] = [];
  const action = getNodeFlowPreviewApplyAction(document, document.nodes[0], false, (...args) => {
    calls.push(args);
    return true;
  });
  assert.equal(action?.(), true);
  assert.deepEqual(calls, [["owner", "old", "old"]]);
  assert.equal(JSON.stringify(document), before);
});

test("Apply resolves the committed result when no historical preview is active", () => {
  const document = fixture();
  delete document.nodes[0].resultPreview;
  let applied: string[] = [];
  const action = getNodeFlowPreviewApplyAction(document, document.nodes[0], false, (...args) => {
    applied = args;
    return true;
  });
  assert.equal(action?.(), true);
  assert.deepEqual(applied, ["owner", "current", "current"]);
});

test("missing or stale run/result references cannot fall back to the committed result", () => {
  const changes: ((document: NodeFlowDocument) => void)[] = [
    (document) => {
      document.runs.shift();
    },
    (document) => {
      document.runs[0].results = [];
    },
    (document) => {
      document.runs[0].results[0].mediaType = "video";
    },
    (document) => {
      document.nodes[0].resultHistory = [];
    },
    (document) => {
      document.nodes[0].resultPreview = { runId: "missing", mediaId: "old" };
    },
    (document) => {
      delete document.nodes[0].resultPreview;
      document.nodes[0].media!.url = "https://example.com/stale.png";
    },
    (document) => {
      delete document.nodes[0].resultPreview;
      document.nodes[0].origin!.mediaId = "old";
    },
    (document) => {
      delete document.nodes[0].resultPreview;
      document.nodes[0].type = "video";
    },
    (document) => {
      delete document.nodes[0].resultPreview;
      document.nodes[0].origin = null;
    },
    (document) => {
      delete document.nodes[0].resultPreview;
      document.nodes[0].media = null;
    },
  ];
  for (const change of changes) {
    const document = fixture();
    change(document);
    assert.equal(
      getNodeFlowPreviewApplyAction(document, document.nodes[0], false, () => {
        assert.fail("invalid results must not apply");
      }),
      null,
    );
  }
});

test("saving, generation locks and removed nodes disable Apply without calling its mutation", () => {
  for (const state of ["saving", "submitting", "unknown", "queued", "running", "removed"]) {
    const document = fixture();
    const node = document.nodes[0];
    if (state === "removed") document.nodes = [];
    if (state !== "saving" && state !== "removed")
      document.runs[1].status = state as NodeFlowRunRecord["status"];
    assert.equal(
      getNodeFlowPreviewApplyAction(document, node, state === "saving", () => {
        assert.fail("locked nodes must not apply");
      }),
      null,
    );
  }
});

test("a rejected commit returns false so the preview cannot show success", () => {
  const document = fixture();
  const action = getNodeFlowPreviewApplyAction(document, document.nodes[0], false, () => false);
  assert.equal(action?.(), false);
});
