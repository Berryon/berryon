import assert from "node:assert/strict";
import test from "node:test";
import {
  getCurrentPageShapeCount,
  shouldShowCanvasEmptyState,
  shouldSuppressCanvasEmptyStateForImport,
} from "./canvas-empty-state";

test("shows the empty state after an empty canvas is hydrated", () => {
  assert.equal(
    shouldShowCanvasEmptyState({ shapeCount: 0, hydrated: true, suppressed: false }),
    true,
  );
});

test("hides the empty state when the canvas has a shape", () => {
  assert.equal(
    shouldShowCanvasEmptyState({ shapeCount: 1, hydrated: true, suppressed: false }),
    false,
  );
});

test("hides the empty state before the canvas is hydrated", () => {
  assert.equal(
    shouldShowCanvasEmptyState({ shapeCount: 0, hydrated: false, suppressed: false }),
    false,
  );
});

test("hides the empty state while another initial canvas flow is pending", () => {
  assert.equal(
    shouldShowCanvasEmptyState({ shapeCount: 0, hydrated: true, suppressed: true }),
    false,
  );
});

test("suppresses the empty state while an enabled remote import is pending", () => {
  assert.equal(
    shouldSuppressCanvasEmptyStateForImport({
      shouldLoadRemoteImport: true,
      remoteImportPending: true,
    }),
    true,
  );
});

test("does not suppress the empty state for a missing or disabled remote import", () => {
  assert.equal(
    shouldSuppressCanvasEmptyStateForImport({
      shouldLoadRemoteImport: false,
      remoteImportPending: true,
    }),
    false,
  );
});

test("does not suppress the empty state after a remote import reaches a terminal state", () => {
  assert.equal(
    shouldSuppressCanvasEmptyStateForImport({
      shouldLoadRemoteImport: true,
      remoteImportPending: false,
    }),
    false,
  );
});

test("counts current-page shape ids without materializing shapes", () => {
  let materializedShapes = false;
  const editor = {
    getCurrentPageShapeIds: () => new Set(["shape:one", "shape:two", "shape:three"]),
    getCurrentPageShapes: () => {
      materializedShapes = true;
      return [];
    },
  };

  assert.equal(getCurrentPageShapeCount(editor), 3);
  assert.equal(materializedShapes, false);
});

test("agent engagement is project scoped and includes drafts, history, active work and recovered runs", async () => {
  const { hasCanvasAgentActivity } = await import("./canvas-empty-state");
  const idle = {
    activeProjectId: "project-a",
    composerDraft: "",
    chatHistory: [],
    isWorking: false,
    activeRunId: null,
  };
  assert.equal(hasCanvasAgentActivity("project-a", idle), false);
  assert.equal(hasCanvasAgentActivity("project-a", { ...idle, composerDraft: "  " }), false);
  for (const activity of [
    { composerDraft: "Create a poster" },
    {
      chatHistory: [
        {
          id: "message",
          role: "user" as const,
          mode: "agent" as const,
          segments: [],
          timestamp: 1,
        },
      ],
    },
    { isWorking: true },
    { activeRunId: "recovered-run" },
  ]) {
    assert.equal(hasCanvasAgentActivity("project-a", { ...idle, ...activity }), true);
    assert.equal(hasCanvasAgentActivity("project-b", { ...idle, ...activity }), false);
  }
});
