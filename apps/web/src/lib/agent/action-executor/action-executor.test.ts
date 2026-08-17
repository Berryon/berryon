import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";
import type { Editor } from "tldraw";
import { getGenerationTaskPlaceholderIndexes } from "./generation-task-placeholder-indexes";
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

test("canvas mutation action modules request saves for persisted shape changes", () => {
  const shapeActions = readFileSync(resolve(actionExecutorDir, "shape-actions.ts"), "utf8");
  const scriptActions = readFileSync(resolve(actionExecutorDir, "script-actions.ts"), "utf8");

  assert.match(shapeActions, /executeMoveShape[\s\S]*requestCanvasSave\(\)/);
  assert.match(shapeActions, /executeDeleteShape[\s\S]*requestCanvasSave\(\)/);
  assert.match(shapeActions, /executeArrangeShapes[\s\S]*requestCanvasSave\(\)/);
  assert.match(scriptActions, /executeCreateScript[\s\S]*requestCanvasSave\(\)/);
  assert.match(scriptActions, /executeUpdateScript[\s\S]*requestCanvasSave\(\)/);
});

test("arrange shapes resolves model-emitted ids without the tldraw shape prefix", () => {
  const updates: Array<{ id: string; x: number; y: number }> = [];
  const shapes = new Map([
    ["shape:image-a", { id: "shape:image-a", type: "image", x: 0, y: 0 }],
    ["shape:image-b", { id: "shape:image-b", type: "image", x: 400, y: 0 }],
  ]);

  const previousWindow = globalThis.window;
  globalThis.window = new EventTarget() as Window & typeof globalThis;

  const editor = {
    getShape: (id: string) => shapes.get(id),
    updateShape: (shape: { id: string; x: number; y: number }) => {
      updates.push({ id: shape.id, x: shape.x, y: shape.y });
    },
  } as unknown as Editor;

  try {
    const didArrange = executeArrangeShapes(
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
