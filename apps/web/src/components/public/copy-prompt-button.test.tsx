import assert from "node:assert/strict";
import test, { after, afterEach } from "node:test";
import { installDomTestGlobals } from "@/lib/dom-test-setup";

const dom = installDomTestGlobals();
const { render, fireEvent, screen, act, cleanup } = await import("@testing-library/react");
const { CopyPromptButton } = await import("./copy-prompt-button");
const { accountCopy } = await import("../../../marketing/data/locales/account");

afterEach(cleanup);
after(() => dom.restore());

test("a denied retry replaces success and an older completion cannot restore it", async (t) => {
  let finish!: () => void;
  const old = new Promise<void>((resolve) => {
    finish = resolve;
  });
  const write = t.mock.method(navigator.clipboard, "writeText", async () => {});
  render(<CopyPromptButton text="a prompt" label="复制提示词" locale="zh-CN" />);
  const button = screen.getByRole("button", { name: "复制提示词" });
  const status = screen.getByRole("status");
  await act(async () => {
    fireEvent.click(button);
  });
  assert.equal(status.textContent, accountCopy["zh-CN"].copied);
  write.mock.mockImplementationOnce(() => old);
  fireEvent.click(button);
  assert.equal(status.textContent, "");
  write.mock.mockImplementationOnce(async () => {
    throw new Error("Denied");
  });
  await act(async () => {
    fireEvent.click(button);
  });
  assert.equal(status.textContent, accountCopy["zh-CN"].copyFailed);
  await act(async () => {
    finish();
    await old;
  });
  assert.equal(status.textContent, accountCopy["zh-CN"].copyFailed);
});
