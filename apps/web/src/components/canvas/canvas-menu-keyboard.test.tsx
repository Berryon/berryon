import assert from "node:assert/strict";
import test, { after, afterEach } from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import type { Editor } from "tldraw";
import { installDomTestGlobals } from "@/lib/dom-test-setup";

const dom = installDomTestGlobals();
const { useState } = await import("react");
const { act, cleanup, fireEvent, render } = await import("@testing-library/react");
const { QueryClient, QueryClientProvider } = await import("@tanstack/react-query");
const { createInstance } = await import("i18next");
const { I18nextProvider } = await import("react-i18next");
const { EditorContext } = await import("tldraw");
const { useKeyboardShortcuts } = await import("@/hooks/use-keyboard-shortcuts");
const { useAIStore } = await import("@/stores/use-ai-store");
const { useAssetStore } = await import("@/stores/use-asset-store");
const { useMockupStore } = await import("@/stores/use-mockup-store");
const { serializeMockupDecals } = await import("@/lib/shapes/mockup/mockup-types");
const { AssetDialog } = await import("../assets/asset-dialog");
const { DialogsProvider, useConfirm } = await import("../common/dialogs");
const { DirectGenerationSettings } = await import("./direct-generation-settings");
const { ModelOptionList, ModelSelect } = await import("./model-select");
const { MockupToolbar } = await import("./mockup/mockup-toolbar");
const { ReferenceImageStack } = await import("./reference-image-stack");
const { ToolbarDropdownButton } = await import("./toolbar-dropdown-button");
const { IMAGE_MODELS, VIDEO_MODELS } = await import("@/stores/ai-store-constants");
const { Popover, PopoverContent, PopoverTrigger } = await import("../ui/popover");
const i18n = createInstance();
await i18n.init({ lng: "en", resources: { en: { canvas: {}, common: {}, assets: {} } } });
const originalProjectId = useAIStore.getState().projectId;
afterEach(() => {
  cleanup();
  useAIStore.setState({ projectId: originalProjectId });
  useAssetStore.getState().closeDialog();
  useMockupStore.getState().setSelectedDecalId(null);
});
after(() => dom.restore());

function noop() {}
function mount(children: React.ReactNode) {
  const calls: string[] = [];
  const editor = {
    getEditingShapeId: () => null,
    menus: { hasAnyOpenMenus: () => false },
    getSelectedShapes: () => [{ id: "shape:test" }],
    deleteShapes: () => calls.push("delete"),
    selectNone: () => calls.push("deselect"),
    setCurrentTool: noop,
  };
  function Canvas() {
    useKeyboardShortcuts(editor as unknown as Editor);
    return null;
  }
  const view = render(
    <I18nextProvider i18n={i18n}>
      <Canvas />
      {children}
    </I18nextProvider>,
  );
  return { ...view, calls };
}

test("the toolbar menu consumes Escape and shields selected shapes from deletion", async () => {
  const v = mount(
    <ToolbarDropdownButton
      icon={null}
      label="Pick"
      options={[{ value: "a", label: "Alpha" }]}
      onSelect={noop}
    />,
  );
  const trigger = v.getByRole("button");
  act(() => trigger.focus());
  fireEvent.pointerDown(trigger, { button: 0 });

  const item = v.getByRole("menuitem", { name: "Alpha" });
  assert.ok(item);
  act(() => item.focus());
  fireEvent.keyDown(item, { key: "Delete" });
  fireEvent.keyDown(item, { key: "Backspace" });
  assert.deepEqual(v.calls, []);
  fireEvent.keyDown(item, { key: "Escape" });
  await act(() => delay(0));
  assert.equal(item.isConnected, false);
  assert.ok(document.activeElement === trigger);
  assert.deepEqual(v.calls, []);
});

test("the model picker closes before the settings popover and returns focus to its own trigger", async () => {
  const v = mount(
    <Popover defaultOpen>
      <PopoverTrigger>Options</PopoverTrigger>
      <PopoverContent>
        <ModelSelect
          hideMediaTabs
          placement="top"
          mediaMode="image"
          currentModel={IMAGE_MODELS[0]}
          currentVideoModel={VIDEO_MODELS[0]}
          onModelChange={noop}
          onMediaModeChange={noop}
          onVideoModelChange={noop}
        />
      </PopoverContent>
    </Popover>,
  );
  const outer = v.getByRole("dialog");
  const trigger = outer.querySelector("button")!;
  fireEvent.click(trigger);
  const item = v
    .getAllByRole("button")
    .find((b) => b.hasAttribute("aria-label") && !outer.contains(b));
  assert.ok(item);
  act(() => item.focus());
  fireEvent.keyDown(item, { key: "Delete" });
  assert.deepEqual(v.calls, []);
  fireEvent.keyDown(item, { key: "Escape" });
  await act(() => delay(0));
  assert.equal(item.isConnected, false);
  assert.equal(outer.isConnected, true);
  assert.ok(document.activeElement === trigger);
  fireEvent.keyDown(trigger, { key: "Escape" });
  await act(() => delay(0));
  assert.equal(outer.isConnected, false);
  assert.deepEqual(v.calls, []);
});

test("a destructive confirmation owns Delete and Backspace even on its cancel button", async () => {
  function Launcher() {
    const confirm = useConfirm();
    return (
      <button
        type="button"
        onClick={() =>
          void confirm({
            title: "Remove?",
            description: "Are you sure?",
            cancelText: "Cancel",
            tone: "destructive",
          })
        }
      >
        Open
      </button>
    );
  }
  const v = mount(
    <DialogsProvider>
      <Launcher />
    </DialogsProvider>,
  );
  fireEvent.click(v.getByText("Open"));
  const cancel = v.getByText("Cancel");
  act(() => cancel.focus());
  fireEvent.keyDown(cancel, { key: "Delete" });
  fireEvent.keyDown(cancel, { key: "Backspace" });
  assert.deepEqual(v.calls, []);
  assert.ok(v.getByRole("alertdialog"));
  fireEvent.click(cancel);
  await act(() => delay(0));
  assert.equal(v.queryByRole("alertdialog"), null);
  fireEvent.keyDown(document.body, { key: "Delete" });
  assert.deepEqual(v.calls, ["delete"]);
});

test("DirectGenerationSettings drills into model list in one dialog and steps back on Escape", async (t) => {
  t.mock.method(globalThis, "fetch", async () =>
    Response.json({ success: true, data: { campaigns: [] } }),
  );
  const client = new QueryClient();
  t.after(() => client.clear());
  useAIStore.setState({ projectId: "test-project" });

  const v = mount(
    <QueryClientProvider client={client}>
      <DirectGenerationSettings mediaMode="image" />
    </QueryClientProvider>,
  );
  const settingsTrigger = v.getByRole("button", { name: "chat.directImageSettings" });
  fireEvent.click(settingsTrigger);
  assert.equal(document.querySelectorAll('[role="dialog"][data-state="open"]').length, 1);

  const modelTrigger = document.querySelector<HTMLButtonElement>(
    "button[data-direct-model-trigger]",
  );
  assert.ok(modelTrigger);
  fireEvent.click(modelTrigger);
  assert.equal(document.querySelectorAll('[role="dialog"][data-state="open"]').length, 1);
  assert.ok(document.activeElement instanceof HTMLButtonElement);
  assert.ok(document.activeElement.closest('[role="dialog"]'));

  fireEvent.keyDown(document.activeElement, { key: "Delete" });
  fireEvent.keyDown(document.activeElement, { key: "Backspace" });
  assert.deepEqual(v.calls, []);

  fireEvent.keyDown(document.activeElement, { key: "Escape" });
  await act(() => delay(0));
  assert.equal(document.querySelectorAll('[role="dialog"][data-state="open"]').length, 1);
  const restoredModelTrigger = document.querySelector<HTMLButtonElement>(
    "button[data-direct-model-trigger]",
  );
  assert.ok(restoredModelTrigger);
  assert.equal(document.activeElement, restoredModelTrigger);

  fireEvent.keyDown(restoredModelTrigger, { key: "Escape" });
  await act(() => delay(0));
  assert.equal(document.querySelectorAll('[role="dialog"][data-state="open"]').length, 0);
  assert.equal(document.activeElement, settingsTrigger);
});

test("ReferenceImageStack shields canvas Delete while open and recovers when menu items shrink", async () => {
  function StackHarness() {
    const [count, setCount] = useState(2);
    const items = [
      { id: "upload", label: "Upload", icon: null, onSelect: noop },
      { id: "canvas", label: "From canvas", icon: null, onSelect: noop },
    ].slice(0, count);
    return (
      <>
        <button type="button" onClick={() => setCount(1)}>
          Shrink
        </button>
        <ReferenceImageStack
          refs={[]}
          onRemove={noop}
          addLabel="Add ref"
          removeLabel="Remove"
          lockedLabel="Locked"
          uploadingLabel="Uploading"
          addMenuItems={items}
        />
      </>
    );
  }
  const v = mount(<StackHarness />);
  const plus = v.getByRole("button", { name: "Add ref" });
  fireEvent.pointerDown(plus, { button: 0 });
  const menuItem = v.getByRole("menuitem", { name: "From canvas" });
  act(() => menuItem.focus());
  fireEvent.keyDown(menuItem, { key: "Delete" });
  assert.deepEqual(v.calls, []);

  fireEvent.click(v.getByRole("button", { name: "Shrink" }));
  await act(() => delay(0));
  assert.equal(v.queryByRole("menu"), null);
  assert.equal(document.querySelector('[data-canvas-shortcuts="off"]'), null);

  fireEvent.keyDown(document.body, { key: "Delete" });
  assert.deepEqual(v.calls, ["delete"]);
});

test("MockupToolbar preserves the active decal when Delete is pressed in a confirmation dialog", async () => {
  let mockupProps = {
    surfaceMode: "ready",
    w: 400,
    h: 400,
    decalsJson: serializeMockupDecals([
      {
        id: "decal-1",
        src: "https://cdn.example.com/a.png",
        x: 0.5,
        y: 0.5,
        w: 0.3,
        h: 0.3,
        rotation: 0,
        opacity: 1,
        warpStrength: 0,
        lightingStrength: 0,
        clipToSubject: true,
        blendMode: "multiply",
      },
    ]),
  };
  const editor = {
    getSelectedShapes: () => [{ id: "shape:mockup-1", type: "mockup", props: mockupProps }],
    getShapePageBounds: () => ({ x: 100, y: 100, w: 400, h: 400 }),
    pageToScreen: (pt: { x: number; y: number }) => pt,
    getShape: (id: string) =>
      id === "shape:mockup-1" ? { id: "shape:mockup-1", type: "mockup", props: mockupProps } : null,
    getCurrentPageShapes: () => [],
    updateShape: (partial: { props?: Partial<typeof mockupProps> }) => {
      if (partial.props) mockupProps = { ...mockupProps, ...partial.props };
    },
  };
  useMockupStore.getState().setSelectedDecalId("decal-1");

  function Launcher() {
    const confirm = useConfirm();
    return (
      <button
        type="button"
        onClick={() =>
          void confirm({
            title: "Delete something else?",
            cancelText: "Keep",
          })
        }
      >
        Confirm
      </button>
    );
  }
  const v = render(
    <I18nextProvider i18n={i18n}>
      <EditorContext.Provider value={editor as unknown as Editor}>
        <DialogsProvider>
          <MockupToolbar projectId="test-project" />
          <Launcher />
        </DialogsProvider>
      </EditorContext.Provider>
    </I18nextProvider>,
  );

  fireEvent.click(v.getByText("Confirm"));
  const cancel = v.getByText("Keep");
  act(() => cancel.focus());
  fireEvent.keyDown(cancel, { key: "Delete" });
  fireEvent.keyDown(cancel, { key: "Backspace" });
  assert.equal(JSON.parse(mockupProps.decalsJson).length, 1);

  fireEvent.click(cancel);
  await act(() => delay(0));
  assert.equal(v.queryByRole("alertdialog"), null);
  fireEvent.keyDown(document.body, { key: "Delete" });
  assert.equal(JSON.parse(mockupProps.decalsJson).length, 0);
});

test("AssetDialog closes nested AlertDialog before exiting selectionMode or closing the dialog", async (t) => {
  t.mock.method(globalThis, "fetch", async (input: RequestInfo | URL) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    if (url.includes("/folders/list")) return Response.json({ success: true, data: [] });
    if (url.includes("/usage"))
      return Response.json({ success: true, data: { usedBytes: 0, quotaBytes: 1024 } });
    return Response.json({ success: true, data: { items: [] } });
  });
  const client = new QueryClient();
  t.after(() => client.clear());

  function ConfirmLauncher() {
    const confirm = useConfirm();
    return (
      <button
        type="button"
        onClick={() =>
          void confirm({
            title: "Remove selected?",
            cancelText: "Back",
            tone: "destructive",
          })
        }
      >
        Trigger confirm
      </button>
    );
  }

  useAssetStore.getState().openDialog("canvas");
  useAssetStore.getState().enterSelectionMode();

  const v = render(
    <QueryClientProvider client={client}>
      <I18nextProvider i18n={i18n}>
        <DialogsProvider>
          <AssetDialog mode="canvas" />
          <ConfirmLauncher />
        </DialogsProvider>
      </I18nextProvider>
    </QueryClientProvider>,
  );

  fireEvent.click(v.getByText("Trigger confirm"));
  const cancel = v.getByText("Back");
  act(() => cancel.focus());
  fireEvent.keyDown(cancel, { key: "Escape" });
  await act(() => delay(0));
  assert.equal(v.queryByRole("alertdialog"), null);
  assert.equal(useAssetStore.getState().selectionMode, true);
  assert.equal(useAssetStore.getState().open, true);

  const assetDialog = v.getByRole("dialog");
  const searchInput = assetDialog.querySelector("input");
  assert.ok(searchInput);
  fireEvent.keyDown(searchInput, { key: "Escape", isComposing: true });
  await act(() => delay(0));
  assert.equal(useAssetStore.getState().selectionMode, true);
  assert.equal(useAssetStore.getState().open, true);

  fireEvent.keyDown(assetDialog, { key: "Escape" });
  await act(() => delay(0));
  assert.equal(useAssetStore.getState().selectionMode, false);
  assert.equal(useAssetStore.getState().open, true);

  fireEvent.keyDown(assetDialog, { key: "Escape" });
  await act(() => delay(0));
  assert.equal(useAssetStore.getState().open, false);
});

test("the shared model menu displays only reliable caller-supplied prices", () => {
  const options = {
    hideMediaTabs: true,
    mediaMode: "image" as const,
    models: IMAGE_MODELS.slice(0, 2),
    currentModel: IMAGE_MODELS[0],
    currentVideoModel: VIDEO_MODELS[0],
    onModelChange: noop,
    onMediaModeChange: noop,
    onVideoModelChange: noop,
  };
  const blank = mount(<ModelOptionList {...options} />);
  assert.doesNotMatch(blank.container.textContent ?? "", /\$[0-9]/);
  blank.unmount();
  const priced = mount(
    <ModelOptionList
      {...options}
      quoteMicroUsd={(m) => (m.id === IMAGE_MODELS[0].id ? 1_250_000 : null)}
    />,
  );
  const [first, second] = priced.container.querySelectorAll("[data-model-id]");
  assert.match(first.textContent ?? "", /\$1\.25/);
  assert.doesNotMatch(second.textContent ?? "", /\$[0-9]/);
});

test("both canvas pickers select Muse and only Flow charges for the connected reference video", async (t) => {
  const { canvas } = await import("@/locales/en/canvas");
  i18n.addResources("en", "canvas", {
    museVideoPromo: canvas.museVideoPromo,
    museVideoPromoEnds: canvas.museVideoPromoEnds,
  });
  let now = Date.parse("2026-12-17T23:59:59Z");
  t.mock.method(Date, "now", () => now);
  const { canvasOptionQuote } = await import("./canvas-generation-quote");
  const { NodeFlowVideoControls } = await import("../node-flow/video-controls");
  const selected: string[] = [];
  const design = mount(
    <ModelOptionList
      hideMediaTabs
      mediaMode="video"
      currentModel={IMAGE_MODELS[0]}
      currentVideoModel={VIDEO_MODELS[0]}
      quoteMicroUsd={(model) => canvasOptionQuote(model, { videoDuration: 5 }, [])}
      onModelChange={noop}
      onMediaModeChange={noop}
      onVideoModelChange={(model) => selected.push(model.id)}
    />,
  );
  const option = design.getByRole("button", { name: "Meta Muse Video 2" });
  assert.match(option.textContent ?? "", /\$0\.48/);
  assert.doesNotMatch(option.textContent ?? "", /50% OFF/);
  now = Date.parse("2026-12-18T00:00:00Z");
  act(() => {
    window.dispatchEvent(new window.Event("focus"));
  });
  assert.match(option.textContent ?? "", /50% OFF/);
  assert.match(option.textContent ?? "", /Ends 2027-01-01 00:00 UTC/);
  assert.match(option.textContent ?? "", /\$0\.24/);
  fireEvent.click(option);
  design.unmount();
  const flow = mount(
    <NodeFlowVideoControls
      nodeId="shot"
      settings={{
        model: "happywan",
        mode: "reference",
        duration: 5,
        aspectRatio: "16:9",
        resolution: "720p",
      }}
      mediaInputs={[
        {
          nodeId: "clip",
          mediaType: "video",
          media: { id: "clip", url: "https://img.berryon.ai/clip.mp4", duration: 5 },
        },
      ]}
      assetReferenceUrls={[]}
      inputs={{ images: 0, clips: 1 }}
      disabled={false}
      onChange={(settings) => selected.push(settings.model)}
    />,
  );
  fireEvent.click(flow.container.querySelector("[data-video-model-trigger]")!);
  const connected = flow.getByRole("button", { name: "Meta Muse Video 2" });
  assert.match(connected.textContent ?? "", /50% OFF/);
  assert.match(connected.textContent ?? "", /\$0\.48/);
  now = Date.parse("2027-01-01T00:00:00Z");
  act(() => {
    document.dispatchEvent(new window.Event("visibilitychange"));
  });
  assert.doesNotMatch(connected.textContent ?? "", /50% OFF/);
  assert.match(connected.textContent ?? "", /\$0\.96/);
  fireEvent.click(connected);
  assert.deepEqual(selected, ["muse-video-2", "muse-video-2"]);
});
