import assert from "node:assert/strict";
import test, { after, afterEach } from "node:test";
import { installDomTestGlobals } from "@/lib/dom-test-setup";
import { InlineRenameInput } from "./inline-rename-input";

const dom = installDomTestGlobals();
const { render, fireEvent, cleanup } = await import("@testing-library/react");
afterEach(cleanup);
after(() => dom.restore());
function mount() {
  const calls: string[] = [];
  const v = render(
    <InlineRenameInput
      label="Page"
      name="A"
      className=""
      maxLength={60}
      onRename={(s) => calls.push(s)}
      onDone={(reason) => {
        calls.push(reason);
        (document.activeElement as HTMLElement)?.blur();
      }}
    />,
  );
  const input = v.getByRole("textbox");
  fireEvent.change(input, { target: { value: "zhong" } });
  return { calls, input };
}
test("IME Enter and Escape leave the draft editable until one explicit commit", () => {
  const { input, calls } = mount();
  fireEvent.keyDown(input, { key: "Enter", isComposing: true });
  fireEvent.keyDown(input, { key: "Escape", keyCode: 229 });
  assert.deepEqual(calls, []);
  fireEvent.change(input, { target: { value: " 中文 " } });
  fireEvent.keyDown(input, { key: "Enter" });
  assert.deepEqual(calls, ["中文", "keyboard"]);
});
test("cancelling cannot commit on a synchronous blur", () => {
  const { input, calls } = mount();
  fireEvent.keyDown(input, { key: "Escape" });
  assert.deepEqual(calls, ["keyboard"]);
});
test("blur commits a changed, non-empty name once", () => {
  const { input, calls } = mount();
  fireEvent.blur(input);
  assert.deepEqual(calls, ["zhong", "blur"]);
});
