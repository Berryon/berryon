import assert from "node:assert/strict";
import test, { after, afterEach } from "node:test";
import type { Editor } from "tldraw";
import type { ProjectReview, ReviewConnection } from "@/hooks/use-project-review";
import { installDomTestGlobals } from "@/lib/dom-test-setup";
import { useCanvasRailStore } from "@/stores/use-canvas-rail-store";

const dom = installDomTestGlobals();
const { act, cleanup, fireEvent, render } = await import("@testing-library/react");
const { createInstance } = await import("i18next");
const { I18nextProvider } = await import("react-i18next");
const { ReviewCommentControls } = await import("./review-comments");
const i18n = createInstance();
await i18n.init({ lng: "en", resources: { en: { canvas: {}, review: {} } } });

afterEach(() => {
  cleanup();
  useCanvasRailStore.setState({ commentToolActive: false });
});
after(() => dom.restore());

function openComment() {
  const listeners = new Set<() => void>();
  const added: Parameters<ProjectReview["addComment"]>[0][] = [];
  let camera = { x: 0, y: 0, z: 1 };
  const editor = {
    store: {
      listen(callback: () => void) {
        listeners.add(callback);
        return () => listeners.delete(callback);
      },
    },
    getContainer: () => document.body,
    getShapeAtPoint: () => undefined,
    getCurrentPageId: () => "page:one",
    getCamera: () => camera,
    setCamera(next: typeof camera) {
      camera = next;
      for (const listener of listeners) listener();
    },
    screenToPage: ({ x, y }: { x: number; y: number }) => ({
      x: x / camera.z - camera.x,
      y: y / camera.z - camera.y,
    }),
    pageToScreen: ({ x, y }: { x: number; y: number }) => ({
      x: (x + camera.x) * camera.z,
      y: (y + camera.y) * camera.z,
    }),
  } as unknown as Editor;
  const addComment: ProjectReview["addComment"] = async (input) => {
    added.push(input);
  };
  const controls = (connection: ReviewConnection, projectId = "one") => (
    <I18nextProvider i18n={i18n}>
      <ReviewCommentControls
        projectId={projectId}
        review={
          {
            connection,
            data: { threads: [], viewer: { canComment: true } },
            addComment,
          } as unknown as ProjectReview
        }
        editor={editor}
        canvasCommentTool
      />
    </I18nextProvider>
  );
  useCanvasRailStore.setState({ commentToolActive: true, commentMarkMode: "pin" });
  const { rerender } = render(controls("connected"));
  const surface = document.querySelector<HTMLElement>("[data-canvas-comment-surface]");
  assert.ok(surface);
  fireEvent.pointerDown(surface, { isPrimary: true, button: 0, clientX: 200, clientY: 220 });
  const input = document.querySelector("textarea");
  assert.ok(input);
  fireEvent.change(input, { target: { value: "align this label" } });
  return { surface, input, added, controls, rerender };
}

test("pan and zoom move the comment box without discarding text or changing the posted anchor", async () => {
  const { surface, input, added } = openComment();
  const form = input.closest("form");
  assert.ok(form);
  fireEvent.wheel(surface, { deltaX: 40, deltaY: 20 });
  assert.equal(form.style.left, "174px");
  assert.equal(form.style.top, "182px");
  fireEvent.wheel(surface, { ctrlKey: true, deltaY: -1, clientX: 160, clientY: 200 });
  assert.equal(document.querySelector("textarea"), input);
  assert.equal(input.value, "align this label");
  fireEvent.keyDown(input, { key: "Enter", metaKey: true, isComposing: true });
  assert.equal(added.length, 0);
  await act(async () => {
    fireEvent.submit(form);
  });
  assert.equal(added.length, 1);
  assert.equal(added[0].body, "align this label");
  assert.equal(added[0].anchor?.x, 200);
  assert.equal(added[0].anchor?.y, 220);
  assert.equal(document.querySelector("textarea"), null);
});

test("a transient disconnect pauses sending but a different project never inherits the draft", () => {
  const { input, added, controls, rerender } = openComment();
  rerender(controls("disconnected"));
  assert.equal(document.querySelector("textarea"), input);
  const send = document.querySelector<HTMLButtonElement>('button[type="submit"]');
  assert.ok(send?.disabled);
  fireEvent.keyDown(input, { key: "Enter", ctrlKey: true });
  assert.equal(added.length, 0);
  rerender(controls("connected"));
  assert.equal(document.querySelector("textarea")?.value, "align this label");
  assert.equal(send.disabled, false);
  rerender(controls("connected", "two"));
  assert.equal(document.querySelector("textarea"), null);
});
