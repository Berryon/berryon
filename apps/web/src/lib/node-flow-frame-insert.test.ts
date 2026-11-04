import assert from "node:assert/strict";
import test from "node:test";
import {
  insertNodeFlowCapturedFrame,
  type NodeFlowFrameEditor,
  type NodeFlowFrameInsertDeps,
} from "./node-flow-frame-insert.ts";

const FRAME = {
  blob: new Blob(["png-bytes"], { type: "image/png" }),
  width: 1280,
  height: 720,
  time: 12.34,
};

function createEditor(log: string[], overrides: Partial<NodeFlowFrameEditor> = {}) {
  const added: {
    position?: { x: number; y: number };
    sourceIds?: string[];
    media?: unknown;
    title?: string;
  }[] = [];
  const editor: NodeFlowFrameEditor = {
    viewportCenter: (type) => {
      log.push(`center:${type ?? "none"}`);
      return { x: 40, y: 60 };
    },
    addNode: (_type, position, sourceIds, media, title) => {
      log.push("addNode");
      added.push({ position, sourceIds, media, title });
      return { id: "node-new" };
    },
    ...overrides,
  };
  return { editor, added };
}

function createDeps(log: string[], overrides: Partial<NodeFlowFrameInsertDeps> = {}) {
  const presignInputs: { filename: string; contentType: string; fileSize: number }[] = [];
  const uploadInputs: { url: string; blob: Blob }[] = [];
  const confirmInputs: {
    key: string;
    filename: string;
    contentType: string;
    fileSize: number;
    width: number;
    height: number;
  }[] = [];
  const deps: NodeFlowFrameInsertDeps = {
    capture: async (url, time) => {
      log.push(`capture:${url}:${time}`);
      return FRAME;
    },
    presign: async (input) => {
      log.push("presign");
      presignInputs.push(input);
      return { key: "uploads/frame.png", uploadUrl: "https://r2.test/put" };
    },
    upload: async (url, blob) => {
      log.push(`upload:${url}:${blob.size}`);
      uploadInputs.push({ url, blob });
      return new Response(null, { status: 200 });
    },
    confirm: async (input) => {
      log.push("confirm");
      confirmInputs.push(input);
      return { id: "asset-1", r2Url: "https://img.berryon.art/frame.png" };
    },
    ...overrides,
  };
  return { deps, presignInputs, uploadInputs, confirmInputs };
}

test("non-video or media-less nodes return null without touching dependencies", async () => {
  const log: string[] = [];
  const { editor } = createEditor(log);
  const { deps } = createDeps(log);

  assert.equal(await insertNodeFlowCapturedFrame(editor, null as never, 1, deps), null);
  assert.equal(
    await insertNodeFlowCapturedFrame(editor, { id: "text", type: "text", media: null }, 1, deps),
    null,
  );
  assert.equal(
    await insertNodeFlowCapturedFrame(editor, { id: "video", type: "video", media: null }, 1, deps),
    null,
  );
  assert.equal(
    await insertNodeFlowCapturedFrame(
      editor,
      { id: "video", type: "video", media: { url: "" } },
      1,
      deps,
    ),
    null,
  );
  // No injected deps at all: the same guard returns null before any capture attempt.
  assert.equal(
    await insertNodeFlowCapturedFrame(editor, { id: "video", type: "video", media: null }, 1),
    null,
  );
  assert.deepEqual(log, []);
});

test("successful capture uploads the PNG and inserts a connected image node", async () => {
  const log: string[] = [];
  const { editor, added } = createEditor(log);
  const { deps, presignInputs, uploadInputs, confirmInputs } = createDeps(log);

  const result = await insertNodeFlowCapturedFrame(
    editor,
    { id: "video-1", type: "video", media: { url: "https://cdn.test/v.mp4" }, title: "Clip" },
    5.5,
    deps,
  );

  assert.deepEqual(result, { assetId: "asset-1", nodeId: "node-new" });
  assert.deepEqual(log, [
    "capture:https://cdn.test/v.mp4:5.5",
    "presign",
    `upload:https://r2.test/put:${FRAME.blob.size}`,
    "confirm",
    "center:image",
    "addNode",
  ]);
  const presign = presignInputs[0]!;
  assert.equal(presign.contentType, "image/png");
  assert.equal(presign.fileSize, FRAME.blob.size);
  assert.match(presign.filename, /^frame-12\.3-\d+\.png$/);
  assert.equal(uploadInputs[0]?.url, "https://r2.test/put");
  assert.equal(uploadInputs[0]?.blob, FRAME.blob);
  assert.deepEqual(confirmInputs[0], {
    key: "uploads/frame.png",
    filename: presign.filename,
    contentType: "image/png",
    fileSize: FRAME.blob.size,
    width: 1280,
    height: 720,
  });
  assert.deepEqual(added[0], {
    position: { x: 40, y: 60 },
    sourceIds: ["video-1"],
    media: { id: "asset-1", url: "https://img.berryon.art/frame.png", width: 1280, height: 720 },
    title: "Clip · 截帧",
  });
});

test("missing source title leaves the inserted node title undefined", async () => {
  const log: string[] = [];
  const { editor, added } = createEditor(log);
  const { deps } = createDeps(log);
  await insertNodeFlowCapturedFrame(
    editor,
    { id: "video-1", type: "video", media: { url: "https://cdn.test/v.mp4" } },
    0,
    deps,
  );
  assert.equal(added[0]?.title, undefined);
});

test("a non-ok upload response rejects before confirm and insert", async () => {
  const log: string[] = [];
  const { editor, added } = createEditor(log);
  const { deps, confirmInputs } = createDeps(log, {
    upload: async () => new Response(null, { status: 500 }),
  });
  await assert.rejects(
    insertNodeFlowCapturedFrame(
      editor,
      { id: "video-1", type: "video", media: { url: "https://cdn.test/v.mp4" } },
      1,
      deps,
    ),
    /Frame upload failed/,
  );
  assert.equal(confirmInputs.length, 0);
  assert.equal(added.length, 0);
});

test("confirm without an id or r2Url rejects without inserting", async () => {
  for (const confirmed of [
    { id: "", r2Url: "https://img.berryon.art/frame.png" },
    { id: "asset-1", r2Url: null },
  ]) {
    const log: string[] = [];
    const { editor, added } = createEditor(log);
    const { deps } = createDeps(log, { confirm: async () => confirmed });
    await assert.rejects(
      insertNodeFlowCapturedFrame(
        editor,
        { id: "video-1", type: "video", media: { url: "https://cdn.test/v.mp4" } },
        1,
        deps,
      ),
      /Frame confirm failed/,
    );
    assert.equal(added.length, 0);
  }
});

test("addNode returning undefined throws the frozen insert error", async () => {
  const log: string[] = [];
  const { editor } = createEditor(log, { addNode: () => undefined });
  const { deps } = createDeps(log);
  await assert.rejects(
    insertNodeFlowCapturedFrame(
      editor,
      { id: "video-1", type: "video", media: { url: "https://cdn.test/v.mp4" } },
      1,
      deps,
    ),
    /Frame insert failed/,
  );
});

test("capture, upload pipeline and editor errors propagate unchanged", async () => {
  const node = { id: "video-1", type: "video", media: { url: "https://cdn.test/v.mp4" } };

  const captureLog: string[] = [];
  const captureEditor = createEditor(captureLog);
  const captureDeps = createDeps(captureLog, {
    capture: async () => {
      throw new Error("capture boom");
    },
  });
  await assert.rejects(
    insertNodeFlowCapturedFrame(captureEditor.editor, node, 1, captureDeps.deps),
    /capture boom/,
  );
  assert.equal(captureDeps.presignInputs.length, 0);

  const presignLog: string[] = [];
  const presignEditor = createEditor(presignLog);
  const presignDeps = createDeps(presignLog, {
    presign: async () => {
      throw new Error("presign boom");
    },
  });
  await assert.rejects(
    insertNodeFlowCapturedFrame(presignEditor.editor, node, 1, presignDeps.deps),
    /presign boom/,
  );

  const editorLog: string[] = [];
  const throwingEditor = createEditor(editorLog, {
    addNode: () => {
      throw new Error("editor boom");
    },
  });
  const editorDeps = createDeps(editorLog);
  await assert.rejects(
    insertNodeFlowCapturedFrame(throwingEditor.editor, node, 1, editorDeps.deps),
    /editor boom/,
  );

  const centerLog: string[] = [];
  const centerEditor = createEditor(centerLog, {
    viewportCenter: () => {
      throw new Error("center boom");
    },
  });
  const centerDeps = createDeps(centerLog);
  await assert.rejects(
    insertNodeFlowCapturedFrame(centerEditor.editor, node, 1, centerDeps.deps),
    /center boom/,
  );
});
