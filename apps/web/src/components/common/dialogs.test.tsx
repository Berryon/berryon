import assert from "node:assert/strict";
import test, { after, afterEach } from "node:test";
import { installDomTestGlobals } from "@/lib/dom-test-setup";

const dom = installDomTestGlobals();
const { StrictMode } = await import("react");
const { render, fireEvent, cleanup, waitFor } = await import("@testing-library/react");
const { createInstance } = await import("i18next");
const { I18nextProvider } = await import("react-i18next");
const { DialogsProvider, useConfirm, usePrompt } = await import("./dialogs");
const i18n = createInstance();
await i18n.init({ lng: "en", resources: { en: { common: {} } } });
afterEach(cleanup);
after(() => dom.restore());

function requestFour() {
  const answers: Promise<unknown>[] = [];
  function Launcher() {
    const confirm = useConfirm(),
      prompt = usePrompt();
    return (
      <button
        type="button"
        onClick={() => {
          answers.push(
            confirm({ title: "First", description: "One" }),
            confirm({ title: "Second", description: "Two" }),
            prompt({ title: "Third", description: "Three", defaultValue: "a" }),
            prompt({ title: "Last", description: "Four", defaultValue: "b" }),
          );
        }}
      >
        Start
      </button>
    );
  }
  const view = render(
    <StrictMode>
      <I18nextProvider i18n={i18n}>
        <DialogsProvider>
          <Launcher />
        </DialogsProvider>
      </I18nextProvider>
    </StrictMode>,
  );
  const opener = view.getByText("Start");
  opener.focus();
  fireEvent.click(opener);
  return { ...view, answers, opener };
}
test("concurrent dialogs wait for the previous exit and resolve in order", async () => {
  const v = requestFour();
  assert.ok(v.getByText("First"));
  assert.equal(v.queryByText("Second"), null);
  fireEvent.click(v.getByText("confirm"));
  await v.findByText("Second");
  fireEvent.click(v.getByText("cancel"));
  await v.findByText("Third");
  fireEvent.change(v.getByRole("textbox"), { target: { value: " result " } });
  fireEvent.click(v.getByText("save"));
  await v.findByText("Last");
  assert.equal((v.getByRole("textbox") as HTMLInputElement).value, "b");
  fireEvent.keyDown(v.getByRole("textbox"), { key: "Escape" });
  assert.deepEqual(await Promise.all(v.answers), [true, false, "result", null]);
  await waitFor(() => assert.ok(document.activeElement === v.opener));
  assert.notEqual(document.body.style.pointerEvents, "none");
});
test("unmount cancels active and queued requests", async () => {
  const v = requestFour();
  v.unmount();
  assert.deepEqual(await Promise.all(v.answers), [false, false, null, null]);
});
