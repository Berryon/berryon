import assert from "node:assert/strict";
import test, { after, afterEach, type TestContext } from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { installDomTestGlobals } from "@/lib/dom-test-setup";

const dom = installDomTestGlobals();
const { useState } = await import("react");
const { act, cleanup, fireEvent, render } = await import("@testing-library/react");
const { QueryClient, QueryClientProvider } = await import("@tanstack/react-query");
const { MemoryRouter } = await import("react-router");
const { createInstance } = await import("i18next");
const { I18nextProvider } = await import("react-i18next");
const { useAIStore } = await import("@/stores/use-ai-store");
const { ComposerControlRow } = await import("./chat-composer-controls");
const { SkillPicker } = await import("./skill-picker");

const i18n = createInstance();
await i18n.init({ lng: "en", resources: { en: { canvas: {}, assets: {} } } });
const originalProject = useAIStore.getState().projectId;
useAIStore.setState({ projectId: "test-project" });

afterEach(() => cleanup());
after(() => {
  useAIStore.setState({ projectId: originalProject });
  dom.restore();
});

function noop() {}

function Controls() {
  const [open, setOpen] = useState(false);
  return (
    <ComposerControlRow
      currentPrompt=""
      hasReferenceImages={false}
      referenceDisabled={false}
      canUseSelectedCanvasImages={false}
      onInsertMentionTrigger={noop}
      onInsertPrompt={noop}
      onOpenSkills={() => setOpen(true)}
      skillPickerSlot={
        <SkillPicker hideTrigger open={open} onOpenChange={setOpen} onSelect={noop} />
      }
      onUploadReference={noop}
      onPickReferenceFromCanvas={noop}
      onUseSelectedCanvasReferences={noop}
      isWorking={false}
      isSubmitting={false}
      canSend={false}
      onSend={noop}
      onInterrupt={noop}
    />
  );
}

function renderControls(t: TestContext, items: unknown[] = []) {
  const requests = t.mock.method(globalThis, "fetch", async () =>
    Response.json({ success: true, data: { skills: [], items } }),
  );
  const client = new QueryClient();
  t.after(() => client.clear());
  const view = render(
    <MemoryRouter>
      <I18nextProvider i18n={i18n}>
        <QueryClientProvider client={client}>
          <style>{'[role="menu"][data-state="closed"] { animation-name: exit; }'}</style>
          <Controls />
        </QueryClientProvider>
      </I18nextProvider>
    </MemoryRouter>,
  );
  const trigger = view.getByRole("button", { name: "shortcutsMenus.plusMenuLabel" });
  return { ...view, trigger, requests };
}

test("Escape returns focus to the plus button without opening a picker", async (t) => {
  const { trigger, getByRole, queryByRole } = renderControls(t);
  fireEvent.keyDown(trigger, { key: "Enter" });
  const menu = getByRole("menu");
  fireEvent.keyDown(menu, { key: "Escape" });
  fireEvent.animationEnd(menu, { animationName: "exit" });
  await act(() => delay(0));
  assert.equal(document.activeElement === trigger, true);
  assert.equal(queryByRole("dialog") !== null, false);
});

for (const picker of ["skills", "moodboard", "promptLibrary"]) {
  test(`the ${picker} picker stays open after the plus menu exits`, async (t) => {
    const { trigger, getByRole, findByRole } = renderControls(t);
    if (picker === "promptLibrary") fireEvent.keyDown(trigger, { key: "Enter" });
    else fireEvent.pointerDown(trigger, { button: 0 });
    const menu = getByRole("menu");
    const item = getByRole("menuitem", { name: `shortcutsMenus.${picker}MenuItem` });
    act(() => item.focus());
    // Run a frame after exit but before Radix's deferred close autofocus.
    const frame: FrameRequestCallback[] = [];
    const raf = t.mock.method(
      globalThis,
      "requestAnimationFrame",
      (callback: FrameRequestCallback) => frame.push(callback),
    );
    if (picker === "promptLibrary") fireEvent.keyDown(item, { key: "Enter" });
    else fireEvent.click(item);

    assert.equal(menu.isConnected, true);
    assert.equal(menu.dataset.state, "closed");
    fireEvent.animationEnd(menu, { animationName: "exit" });
    raf.mock.restore();
    act(() => {
      for (const callback of frame) callback(performance.now());
    });
    await act(() => delay(0));
    assert.equal(menu.isConnected, false);
    const dialog = await findByRole("dialog");
    if (picker === "promptLibrary")
      assert.ok(dialog.querySelector('[placeholder="promptLibrary.search"]'));
    else
      assert.ok(
        dialog.textContent?.includes(
          picker === "skills" ? "chat.skills.empty" : "moodboardPicker.title",
        ),
      );
  });
}

test("reopening the menu during its exit cancels a pending picker", async (t) => {
  const { trigger, getByRole, queryByRole } = renderControls(t);
  fireEvent.pointerDown(trigger, { button: 0 });
  const menu = getByRole("menu");
  const item = getByRole("menuitem", { name: "shortcutsMenus.moodboardMenuItem" });
  act(() => item.focus());
  fireEvent.click(item);
  assert.equal(menu.dataset.state, "closed");
  fireEvent.pointerDown(trigger, { button: 0 });
  assert.equal(menu.dataset.state, "open");
  fireEvent.keyDown(menu, { key: "Escape" });
  fireEvent.animationEnd(menu, { animationName: "exit" });
  await act(() => delay(0));
  assert.equal(queryByRole("dialog") !== null, false);
  assert.equal(document.activeElement === trigger, true);
});

test("Escape cancels a moodboard rename without saving or dismissing the picker", async (t) => {
  const { trigger, getByRole, findByRole, requests } = renderControls(t, [
    {
      id: "studio",
      name: "Studio",
      imageCount: 1,
      previewImages: [],
    },
  ]);
  fireEvent.pointerDown(trigger, { button: 0 });
  const menu = getByRole("menu");
  fireEvent.click(getByRole("menuitem", { name: "shortcutsMenus.moodboardMenuItem" }));
  fireEvent.animationEnd(menu, { animationName: "exit" });
  fireEvent.click(await findByRole("button", { name: "moodboardPicker.rename" }));
  const input = getByRole("textbox");
  fireEvent.change(input, { target: { value: "Uncommitted" } });
  const requestCount = requests.mock.callCount();
  fireEvent.keyDown(input, { key: "Escape" });
  await act(() => delay(0));
  assert.equal(requests.mock.callCount(), requestCount);
  assert.ok(getByRole("button", { name: /Studio/ }));
  assert.equal(getByRole("dialog").dataset.state, "open");
});

test("composition Escape does not dismiss prompt search or transfer focus", async (t) => {
  const { trigger, getByRole, findByRole } = renderControls(t);
  fireEvent.keyDown(trigger, { key: "Enter" });
  const menu = getByRole("menu");
  fireEvent.click(getByRole("menuitem", { name: "shortcutsMenus.promptLibraryMenuItem" }));
  fireEvent.animationEnd(menu, { animationName: "exit" });
  const input = await findByRole("textbox");
  act(() => input.focus());
  fireEvent.keyDown(input, { key: "Escape", isComposing: true });
  assert.ok(input.isConnected && document.activeElement === input);
  fireEvent.keyDown(input, { key: "Escape" });
  await act(() => delay(0));
  assert.ok(!input.isConnected && document.activeElement === trigger);
});

test("changing projects while a menu exits drops the old picker request", async (t) => {
  const { trigger, getByRole, queryByRole } = renderControls(t);
  fireEvent.pointerDown(trigger, { button: 0 });
  const menu = getByRole("menu");
  fireEvent.click(getByRole("menuitem", { name: "shortcutsMenus.skillsMenuItem" }));
  try {
    act(() => useAIStore.setState({ projectId: "next-project" }));
    fireEvent.animationEnd(menu, { animationName: "exit" });
    await act(() => delay(0));
    assert.equal(queryByRole("dialog"), null);
  } finally {
    act(() => useAIStore.setState({ projectId: "test-project" }));
  }
});
