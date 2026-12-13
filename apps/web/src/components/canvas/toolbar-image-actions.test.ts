import assert from "node:assert/strict";
import test, { after } from "node:test";
import type { TFunction } from "i18next";
import type { Editor, TLImageShape } from "tldraw";
import { installDomTestGlobals } from "@/lib/dom-test-setup";

const dom = installDomTestGlobals();
after(() => dom.restore());
const { getToolbarImageActions } = await import("./toolbar-image-actions");

test("image actions use the current selection and route each studio edit to its tab", () => {
  const opened: string[] = [];
  let shape = { type: "image", id: "shape:one" } as TLImageShape | null;
  const actions = getToolbarImageActions({
    editor: {} as Editor,
    t: ((key: string) => key) as TFunction<"canvas">,
    projectId: "p",
    getSelectedShape: () => shape,
    getSelectedAssetUrl: () => "example.png",
    getSelectedImageMeta: () => ({ source: "uploaded" }),
    props: {
      isDragging: false,
      quickEditMode: null,
      onActivateQuickEdit: () => {},
      onStartStudioEdit: (id, tab) => opened.push(`${id}-${tab}`),
      onStartPinMode: (id) => opened.push(id),
    },
  });
  actions.handleAnnotationEdit();
  actions.handleEditText();
  actions.handleEraser();
  actions.handlePinMode();
  shape = null;
  actions.handleEraser();
  assert.deepEqual(opened, ["shape:one-object", "shape:one-text", "shape:one-mask", "shape:one"]);
});
