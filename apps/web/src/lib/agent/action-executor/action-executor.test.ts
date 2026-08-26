import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";
import type { Editor } from "tldraw";
import { getGenerationTaskPlaceholderIndexes } from "./generation-task-placeholder-indexes";
import { executeUpdateScript } from "./script-actions";
import { executeArrangeShapes } from "./shape-actions";

const actionExecutorDir = resolve(import.meta.dirname);

test("generation task submission action requests a canvas save after creating a placeholder", () => {
  const source = readFileSync(resolve(actionExecutorDir, "image-actions.ts"), "utf8");

  assert.match(source, /import \{ requestCanvasSave \} from "@\/lib\/canvas-events"/);
  assert.match(source, /createPlaceholderShape\(editor,[\s\S]*requestCanvasSave\(\)/);
  assert.match(source, /refreshTasks\(\[action\.taskId\], \{ includePayload: true \}\)/);
});

test("agent placeholder groups use the shared non-overlapping canvas placement", () => {
  const source = readFileSync(resolve(actionExecutorDir, "image-actions.ts"), "utf8");

  assert.match(
    source,
    /const layoutWidth = width \* outputCount \+ PLACEHOLDER_GAP \* \(outputCount - 1\)/,
  );
  assert.match(source, /findNonOverlappingPosition\(editor, \[\], layoutWidth, height/);
  assert.match(source, /getPlaceholderLayout\([\s\S]*?outputIndexes\.length,\n\s*\)/);
  assert.doesNotMatch(source, /lastPlaceholderTimestamp|pendingPlaceholderCount/);
});

test("generation task submission creates one binding per provider output", () => {
  assert.deepEqual(
    getGenerationTaskPlaceholderIndexes({
      _type: "generation_task_submitted",
      taskId: "task-midjourney",
      projectId: "project-1",
      mediaType: "image",
      prompt: "editorial portrait",
      aspectRatio: "4:5",
      outputCount: 4,
    }),
    [0, 1, 2, 3],
  );
});

test("canvas mutation action modules wait for persisted shape changes", () => {
  const shapeActions = readFileSync(resolve(actionExecutorDir, "shape-actions.ts"), "utf8");
  const scriptActions = readFileSync(resolve(actionExecutorDir, "script-actions.ts"), "utf8");
  const canvas = readFileSync(
    resolve(actionExecutorDir, "../../../components/canvas/tldraw-canvas.tsx"),
    "utf8",
  );

  assert.match(shapeActions, /executeMoveShape[\s\S]*await requestCanvasSaveAndWait\(\)/);
  assert.match(shapeActions, /executeDeleteShape[\s\S]*await requestCanvasSaveAndWait\(\)/);
  assert.match(shapeActions, /executeArrangeShapes[\s\S]*await requestCanvasSaveAndWait\(\)/);
  assert.match(scriptActions, /executeCreateScript[\s\S]*await requestCanvasSaveAndWait\(\)/);
  assert.match(scriptActions, /executeUpdateScript[\s\S]*await requestCanvasSaveAndWait\(\)/);
  assert.match(canvas, /onCanvasSaveRequest\(\(requestId\)[\s\S]*performSave\(false, requestId\)/);
});

test("arrange shapes resolves model-emitted ids and waits for the matching save", async () => {
  const updates: Array<{ id: string; x: number; y: number }> = [];
  const shapes = new Map([
    ["shape:image-a", { id: "shape:image-a", type: "image", x: 0, y: 0 }],
    ["shape:image-b", { id: "shape:image-b", type: "image", x: 400, y: 0 }],
  ]);

  const previousWindow = globalThis.window;
  globalThis.window = new EventTarget() as Window & typeof globalThis;
  window.addEventListener("canvas:requestSave", (event) => {
    const detail = (event as CustomEvent<{ requestId?: string }>).detail;
    window.dispatchEvent(new CustomEvent("canvas:saved", { detail }));
  });

  const editor = {
    getShape: (id: string) => shapes.get(id),
    updateShape: (shape: { id: string; x: number; y: number }) => {
      updates.push({ id: shape.id, x: shape.x, y: shape.y });
    },
  } as unknown as Editor;

  try {
    const didArrange = await executeArrangeShapes(
      {
        layout: "row",
        positions: [
          { shapeId: "image-a", x: 100, y: 120 },
          { shapeId: "shape:image-b", x: 440, y: 120 },
        ],
      },
      editor,
    );

    assert.equal(didArrange, true);
    assert.deepEqual(updates, [
      { id: "shape:image-a", x: 100, y: 120 },
      { id: "shape:image-b", x: 440, y: 120 },
    ]);
  } finally {
    globalThis.window = previousWindow;
  }
});

test("update script reports failure when the target shape does not exist", async () => {
  const editor = { getShape: () => undefined } as unknown as Editor;

  const didUpdate = await executeUpdateScript(
    { shapeId: "shape:missing", content: "New content" },
    editor,
  );

  assert.equal(didUpdate, false);
});

test("update script append mode preserves existing content", async () => {
  const previousWindow = globalThis.window;
  globalThis.window = new EventTarget() as Window & typeof globalThis;
  window.addEventListener("canvas:requestSave", (event) => {
    const detail = (event as CustomEvent<{ requestId?: string }>).detail;
    window.dispatchEvent(new CustomEvent("canvas:saved", { detail }));
  });
  let updatedContent = "";
  const editor = {
    getShape: () => ({
      id: "shape:checklist",
      type: "script",
      props: { content: "Original checklist" },
    }),
    updateShape: (shape: { props: { content?: string } }) => {
      updatedContent = shape.props.content ?? "";
    },
  } as unknown as Editor;

  try {
    const didUpdate = await executeUpdateScript(
      {
        shapeId: "shape:checklist",
        content: "New response strategy",
        mode: "append",
      },
      editor,
    );

    assert.equal(didUpdate, true);
    assert.equal(updatedContent, "Original checklist\n\nNew response strategy");
  } finally {
    globalThis.window = previousWindow;
  }
});
