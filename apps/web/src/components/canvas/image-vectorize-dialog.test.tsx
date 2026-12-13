import assert from "node:assert/strict";
import test, { after, afterEach } from "node:test";
import type { Editor } from "tldraw";
import { installDomTestGlobals } from "@/lib/dom-test-setup";
import type { InkvecClient, InkvecResult } from "@/lib/svg/inkvec-client";
import type { InkvecRequest } from "@/lib/svg/inkvec-presets";
import { toolbarExtras as en } from "@/locales/en/canvas-toolbar-extras";
import { toolbarExtras as zh } from "@/locales/zh-CN/canvas-toolbar-extras";

const dom = installDomTestGlobals();
const { act, cleanup, fireEvent, render, waitFor } = await import("@testing-library/react");
const { createInstance } = await import("i18next");
const { I18nextProvider, initReactI18next } = await import("react-i18next");
const {
  AssetRecordType,
  createShapeId,
  createTLStore,
  defaultBindingUtils,
  defaultShapeUtils,
  defaultTools,
  Editor: TldrawEditor,
  EditorContext,
} = await import("tldraw");
const { SvgShapeUtil } = await import("@/lib/shapes/svg/svg-shape-util");
const { ImageVectorizeDialog } = await import("./image-vectorize-dialog");
const i18n = createInstance();
await i18n.use(initReactI18next).init({
  lng: "en",
  ns: ["canvas"],
  defaultNS: "canvas",
  resources: { en: { canvas: { floatingToolbar: en } } },
  react: { useSuspense: false },
});
const editors: Editor[] = [];
afterEach(() => {
  cleanup();
  for (const editor of editors.splice(0)) editor.dispose();
  document.body.replaceChildren();
});
after(() => dom.restore());

const output: InkvecResult = {
  svgText: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 32"><path d="M0 0"/></svg>',
  byteSize: 80,
  pathCount: 1,
  durationMs: 1,
};
function setup({
  mimeType = "image/png",
  animated = false,
  trace,
}: {
  mimeType?: string;
  animated?: boolean;
  trace?: InkvecClient["trace"];
} = {}) {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const shapeUtils = [...defaultShapeUtils, SvgShapeUtil];
  const editor = new TldrawEditor({
    store: createTLStore({ shapeUtils, bindingUtils: defaultBindingUtils }),
    shapeUtils,
    bindingUtils: defaultBindingUtils,
    tools: defaultTools,
    getContainer: () => container,
  });
  editors.push(editor);
  const id = createShapeId();
  const assetId = AssetRecordType.createId();
  editor.createAssets([
    {
      id: assetId,
      type: "image",
      typeName: "asset",
      props: {
        w: 64,
        h: 32,
        src: `data:${mimeType};base64,YQ==`,
        name: "tree.png",
        mimeType,
        isAnimated: animated,
      },
      meta: {},
    },
  ]);
  editor.createShape({ id, type: "image", props: { assetId, w: 320, h: 160 } });
  const requests: InkvecRequest[] = [];
  let closed = 0;
  let disposed = false;
  const client = {
    trace: ((request, onProgress) => {
      requests.push(request);
      if (trace) return trace(request, onProgress);
      return Promise.resolve(output);
    }) as InkvecClient["trace"],
    dispose: () => {
      disposed = true;
    },
  };
  const ui = render(
    <I18nextProvider i18n={i18n}>
      <EditorContext.Provider value={editor}>
        <ImageVectorizeDialog projectId="p" shapeId={id} client={client} onClose={() => closed++} />
      </EditorContext.Provider>
    </I18nextProvider>,
  );
  return { ui, editor, id, requests, closed: () => closed, disposed: () => disposed };
}

test("dialog controls retrace, show dynamic preset hints, avoid close autofocus, and place native SVG", async () => {
  const { ui, editor, id, requests, closed, disposed } = setup();
  await ui.findByText(/1 path ·/);
  assert.notEqual(document.activeElement, ui.getByRole("button", { name: en.vectorizeClose }));
  assert.ok(ui.getByText(en.vectorizePresetHint_color));
  const button = (name: string) => ui.getByRole("button", { name });
  for (const label of [
    en.vectorize_color,
    en.vectorize_detail,
    en.vectorize_monochrome,
    en.vectorize_compact,
  ])
    assert.ok(button(label));
  assert.equal(ui.queryByText(/ai denoiser/i), null);
  assert.match(
    ui.getByAltText(en.vectorize_vector).getAttribute("src") ?? "",
    /^data:image\/svg\+xml/,
  );
  fireEvent.click(button(en.vectorize_original));
  assert.equal(ui.queryByAltText(en.vectorize_vector), null);
  fireEvent.click(button(en.vectorize_vector));
  fireEvent.click(button("4x"));
  fireEvent.click(button(en.vectorize_dark));
  assert.equal(ui.getByAltText(en.vectorize_vector).parentElement?.style.transform, "scale(4)");
  assert.equal(requests.length, 1);
  fireEvent.click(button(en.vectorize_detail));
  assert.ok(ui.getByText(en.vectorizePresetHint_detail));
  fireEvent.click(button(en.vectorize_monochrome));
  assert.ok(ui.getByText(en.vectorizePresetHint_monochrome));
  fireEvent.click(button(en.vectorize_compact));
  assert.ok(ui.getByText(en.vectorizePresetHint_compact));
  fireEvent.click(button(en.vectorize_detail));
  fireEvent.click(ui.getByRole("switch"));
  await waitFor(() => assert.equal(requests.at(-1)?.transparentBackground, true));
  assert.equal(requests.at(-1)?.preset, "detail");
  fireEvent.click(button(en.vectorizePlace));
  assert.equal(closed(), 1);
  assert.equal(editor.getShape(id)?.type, "image");
  const svg = editor.getSelectedShapes()[0];
  assert.equal(svg.type, "svg");
  assert.equal(svg.meta.naturalWidth, 64);
  assert.equal((svg.props as { name: string }).name, "tree");
  ui.unmount();
  assert.equal(disposed(), true);
});

test("GIF and animated assets are blocked before tracing", async () => {
  for (const options of [{ mimeType: "image/gif" }, { animated: true }]) {
    const { ui, requests } = setup(options);
    await ui.findByText(en.vectorizeAnimated);
    assert.equal(requests.length, 0);
    assert.equal(ui.queryByText(en.vectorizePlace), null);
    ui.unmount();
  }
});

test("download progress leaves controls enabled and stale traces cannot replace the latest result", async () => {
  let finish!: (result: InkvecResult) => void;
  const { ui } = setup({
    trace: async (req, progress) => {
      if (req.preset === "detail") return { ...output, pathCount: 7 };
      progress?.({ stage: "downloading-tracer", receivedBytes: 10, totalBytes: 100 });
      return new Promise((resolve) => {
        finish = resolve;
      });
    },
  });
  await ui.findByText(en["vectorize_downloading-tracer"]);
  assert.equal(ui.getByRole("progressbar").getAttribute("value"), "10");
  assert.ok(ui.getByText(en.vectorizePlace).hasAttribute("disabled"));
  fireEvent.click(ui.getByRole("button", { name: en.vectorize_detail }));
  await waitFor(() => assert.ok(!ui.getByText(en.vectorizePlace).hasAttribute("disabled")));
  await act(async () => finish({ ...output, pathCount: 99 }));
  assert.equal(ui.queryByText(/99 paths/), null);
  assert.ok(ui.getByText(/7 paths ·/));
});

test("trace retry and SVG download preserve the original file stem", async (t) => {
  let failed = false;
  const { ui } = setup({
    trace: async () => {
      if (!failed) {
        failed = true;
        throw new Error("trace");
      }
      return output;
    },
  });
  await ui.findByText(en.vectorizeFailed);
  fireEvent.click(ui.getByText(en.vectorizeRetry));
  await ui.findByText(/1 path ·/);
  let filename = "";
  t.mock.method(HTMLAnchorElement.prototype, "click", function (this: HTMLAnchorElement) {
    filename = this.download;
  });
  const createUrl = t.mock.method(URL, "createObjectURL", () => "blob:local");
  fireEvent.click(ui.getByText(en.vectorizeDownload));
  assert.equal(filename, "tree.svg");
  const blob = createUrl.mock.calls[0].arguments[0] as Blob;
  assert.equal(blob.type, "image/svg+xml");
  assert.equal(await blob.text(), output.svgText);
});

test("toolbar locale keys stay identical", () => {
  assert.deepEqual(Object.keys(en).sort(), Object.keys(zh).sort());
});

test("source failure retries loading, and a GIF response overrides an inaccurate asset MIME", async (t) => {
  let attempts = 0;
  const originalFetch = globalThis.fetch;
  t.mock.method(globalThis, "fetch", async (url: RequestInfo | URL, options?: RequestInit) => {
    if (!String(url).startsWith("data:image/png")) return originalFetch(url, options);
    attempts++;
    if (attempts === 1) throw new Error("offline");
    return new Response("GIF89a", { headers: { "Content-Type": "image/gif" } });
  });
  const { ui, requests } = setup();
  await ui.findByText(en.vectorizeSourceError);
  fireEvent.click(ui.getByText(en.vectorizeRetry));
  await ui.findByText(en.vectorizeAnimated);
  assert.equal(requests.length, 0);
});

test("APNG bytes are blocked even when asset metadata says not animated", async (t) => {
  const apng = new Uint8Array([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 8, 0x61, 0x63, 0x54, 0x4c, 0, 0, 0, 2,
    0, 0, 0, 0, 0, 0, 0, 0,
  ]);
  const originalFetch = globalThis.fetch;
  t.mock.method(globalThis, "fetch", async (url: RequestInfo | URL, options?: RequestInit) => {
    if (!String(url).startsWith("data:image/")) return originalFetch(url, options);
    return new Response(apng, { headers: { "Content-Type": "image/png" } });
  });
  const { ui, requests } = setup({ mimeType: "image/png" });
  await ui.findByText(en.vectorizeAnimated);
  assert.equal(requests.length, 0);
});

test("animated WebP bytes are blocked even when asset metadata says not animated", async (t) => {
  const animWebp = new Uint8Array([
    ...Buffer.from("RIFF"),
    20,
    0,
    0,
    0,
    ...Buffer.from("WEBP"),
    ...Buffer.from("VP8X"),
    10,
    0,
    0,
    0,
    0x02,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
  ]);
  const originalFetch = globalThis.fetch;
  t.mock.method(globalThis, "fetch", async (url: RequestInfo | URL, options?: RequestInit) => {
    if (!String(url).startsWith("data:image/")) return originalFetch(url, options);
    return new Response(animWebp, { headers: { "Content-Type": "image/webp" } });
  });
  const { ui, requests } = setup({ mimeType: "image/webp" });
  await ui.findByText(en.vectorizeAnimated);
  assert.equal(requests.length, 0);
});

test("preset switch keeps previous vector preview visible while disabling place until finished", async () => {
  let resolveSecond!: (value: InkvecResult) => void;
  let calls = 0;
  const { ui } = setup({
    trace: () => {
      calls++;
      if (calls === 1) return Promise.resolve(output);
      return new Promise((resolve) => {
        resolveSecond = resolve;
      });
    },
  });
  await ui.findByText(/1 path ·/);
  fireEvent.click(ui.getByRole("button", { name: en.vectorize_detail }));
  await ui.findByText(en.vectorize_tracing);
  assert.ok(ui.getByAltText(en.vectorize_vector));
  assert.ok(ui.getByText(en.vectorizePlace).hasAttribute("disabled"));
  assert.ok(ui.getByText(en.vectorizeDownload).hasAttribute("disabled"));
  await act(async () => resolveSecond({ ...output, pathCount: 12 }));
  await ui.findByText(/12 paths/);
  assert.ok(!ui.getByText(en.vectorizePlace).hasAttribute("disabled"));
});

test("failed retrace disables download and place instead of exporting the stale SVG", async () => {
  let calls = 0;
  const { ui } = setup({
    trace: () => {
      calls++;
      if (calls === 1) return Promise.resolve(output);
      return Promise.reject(new Error("trace failed"));
    },
  });
  await ui.findByText(/1 path ·/);
  fireEvent.click(ui.getByRole("button", { name: en.vectorize_detail }));
  await ui.findByText(en.vectorizeFailed);
  assert.ok(ui.getByText(en.vectorizePlace).hasAttribute("disabled"));
  assert.ok(ui.getByText(en.vectorizeDownload).hasAttribute("disabled"));
});

test("APNG with large metadata chunk past 64 KiB is blocked before tracing", async (t) => {
  const chunk = (type: string, data: Uint8Array) => {
    const buf = new Uint8Array(12 + data.length);
    new DataView(buf.buffer).setUint32(0, data.length, false);
    buf.set(Buffer.from(type), 4);
    buf.set(data, 8);
    return buf;
  };
  const actl = new Uint8Array(8);
  new DataView(actl.buffer).setUint32(0, 2, false);
  const payload = Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", new Uint8Array(13)),
    chunk("zTXt", new Uint8Array(70_000)),
    chunk("acTL", actl),
    chunk("IDAT", new Uint8Array(4)),
  ]);
  const originalFetch = globalThis.fetch;
  t.mock.method(globalThis, "fetch", async (url: RequestInfo | URL, options?: RequestInit) => {
    if (!String(url).startsWith("data:image/")) return originalFetch(url, options);
    return new Response(payload, { headers: { "Content-Type": "image/png" } });
  });
  const { ui, requests } = setup({ mimeType: "image/png" });
  await ui.findByText(en.vectorizeAnimated);
  assert.equal(requests.length, 0);
});

test("closing the vectorize dialog restores keyboard focus to the toolbar trigger instead of body", async () => {
  const trigger = document.createElement("button");
  trigger.setAttribute("data-canvas-toolbar-more", "");
  document.body.appendChild(trigger);
  const { ui, editor, id } = setup();
  editor.select(id);
  await ui.findByText(/1 path ·/);
  ui.unmount();
  await waitFor(() => assert.ok(document.activeElement === trigger));

  cleanup();
  trigger.remove();
  const second = setup();
  await second.ui.findByText(/1 path ·/);
  second.ui.unmount();
  await waitFor(() => assert.ok(document.activeElement === second.editor.getContainer()));
});
