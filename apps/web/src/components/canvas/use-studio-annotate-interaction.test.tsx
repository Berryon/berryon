import assert from "node:assert/strict";
import test, { after, afterEach } from "node:test";
import { installDomTestGlobals } from "@/lib/dom-test-setup";
import type { AnnotationKind, ImageAnnotation } from "./annotation-edit-types";
import type { AnnotationPromptEditorHandle } from "./annotation-prompt-editor";

const dom = installDomTestGlobals();
const React = await import("react");
const { useRef, useState } = React;
const { cleanup, fireEvent, render } = await import("@testing-library/react");
const { useStudioAnnotateInteraction } = await import("./use-studio-annotate-interaction");

afterEach(() => {
  cleanup();
  document.body.replaceChildren();
});
after(() => dom.restore());

interface HarnessProps {
  tool: AnnotationKind | "erase";
  isActive?: boolean;
  isSubmitting?: boolean;
  inserted?: ImageAnnotation[];
}

function InteractionHarness({
  tool,
  isActive = true,
  isSubmitting = false,
  inserted = [],
}: HarnessProps) {
  const [annotations, setAnnotations] = useState<ImageAnnotation[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const promptEditorRef = useRef<AnnotationPromptEditorHandle | null>({
    insertAnnotation: (annotation) => {
      inserted.push(annotation);
    },
    removeAnnotation: () => {},
    focusAnnotation: () => true,
    hasAnnotation: () => false,
  });

  const {
    draftStroke,
    draftRect,
    handlePointerDown,
    handlePointerMove,
    handlePointerUp,
    handlePointerCancel,
  } = useStudioAnnotateInteraction({
    isActive,
    isSubmitting,
    tool,
    screenBounds: { x: 100, y: 100, w: 400, h: 400 },
    annotations,
    setAnnotations,
    selectedId,
    setSelectedId,
    promptEditorRef,
  });

  return (
    <div>
      <div
        data-testid="surface"
        ref={(el) => {
          if (el && !el.setPointerCapture) {
            el.setPointerCapture = () => {};
          } else if (el) {
            el.setPointerCapture = () => {};
          }
        }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerCancel}
      />
      <div data-testid="count">{annotations.length}</div>
      <div data-testid="selected">{selectedId ?? "none"}</div>
      <div data-testid="draft-stroke-len">{draftStroke.length}</div>
      <div data-testid="has-draft-rect">{draftRect ? "yes" : "no"}</div>
      <div data-testid="kinds">{annotations.map((item) => item.kind).join(",")}</div>
    </div>
  );
}

test("point tool creates a normalized point annotation and inserts it into promptEditorRef", () => {
  const inserted: ImageAnnotation[] = [];
  const { getByTestId } = render(<InteractionHarness tool="point" inserted={inserted} />);
  const surface = getByTestId("surface");

  fireEvent.pointerDown(surface, { button: 0, clientX: 300, clientY: 200, pointerId: 1 });

  assert.equal(getByTestId("count").textContent, "1");
  assert.equal(getByTestId("kinds").textContent, "point");
  assert.equal(inserted.length, 1);
  assert.equal(inserted[0].kind, "point");
  if (inserted[0].kind === "point") {
    assert.ok(Math.abs(inserted[0].point.x - 0.5) < 1e-6);
    assert.ok(Math.abs(inserted[0].point.y - 0.25) < 1e-6);
  }
});

test("area tool creates an area annotation when >= 0.02 and ignores tiny drags", () => {
  const inserted: ImageAnnotation[] = [];
  const { getByTestId } = render(<InteractionHarness tool="area" inserted={inserted} />);
  const surface = getByTestId("surface");

  // Tiny drag (< 0.02 of 400px = 8px) -> ignored
  fireEvent.pointerDown(surface, { button: 0, clientX: 120, clientY: 120, pointerId: 1 });
  fireEvent.pointerUp(surface, { button: 0, clientX: 124, clientY: 124, pointerId: 1 });
  assert.equal(getByTestId("count").textContent, "0");

  // Meaningful drag -> created
  fireEvent.pointerDown(surface, { button: 0, clientX: 140, clientY: 140, pointerId: 2 });
  assert.equal(getByTestId("has-draft-rect").textContent, "yes");
  fireEvent.pointerMove(surface, { clientX: 260, clientY: 260, pointerId: 2 });
  fireEvent.pointerUp(surface, { button: 0, clientX: 260, clientY: 260, pointerId: 2 });

  assert.equal(getByTestId("count").textContent, "1");
  assert.equal(getByTestId("kinds").textContent, "area");
  assert.equal(getByTestId("has-draft-rect").textContent, "no");
  assert.equal(inserted.length, 1);
});

test("stroke tool commits multi-point stroke and pointerCancel discards drafts cleanly", () => {
  const { getByTestId } = render(<InteractionHarness tool="stroke" />);
  const surface = getByTestId("surface");

  // Cancelled stroke clears draft without committing
  fireEvent.pointerDown(surface, { button: 0, clientX: 150, clientY: 150, pointerId: 1 });
  fireEvent.pointerMove(surface, { clientX: 200, clientY: 200, pointerId: 1 });
  assert.equal(getByTestId("draft-stroke-len").textContent, "2");
  fireEvent.pointerCancel(surface, { pointerId: 1 });
  assert.equal(getByTestId("draft-stroke-len").textContent, "0");
  assert.equal(getByTestId("count").textContent, "0");

  // Completed stroke commits one stroke annotation
  fireEvent.pointerDown(surface, { button: 0, clientX: 150, clientY: 150, pointerId: 2 });
  fireEvent.pointerMove(surface, { clientX: 220, clientY: 220, pointerId: 2 });
  fireEvent.pointerUp(surface, { button: 0, clientX: 220, clientY: 220, pointerId: 2 });
  assert.equal(getByTestId("count").textContent, "1");
  assert.equal(getByTestId("kinds").textContent, "stroke");
  assert.equal(getByTestId("draft-stroke-len").textContent, "0");
});

test("isActive=false and isSubmitting=true ignore pointer-down events", () => {
  const { getByTestId, rerender } = render(<InteractionHarness tool="point" isActive={false} />);
  fireEvent.pointerDown(getByTestId("surface"), {
    button: 0,
    clientX: 200,
    clientY: 200,
    pointerId: 1,
  });
  assert.equal(getByTestId("count").textContent, "0");

  rerender(<InteractionHarness tool="point" isActive isSubmitting />);
  fireEvent.pointerDown(getByTestId("surface"), {
    button: 0,
    clientX: 200,
    clientY: 200,
    pointerId: 2,
  });
  assert.equal(getByTestId("count").textContent, "0");
});
