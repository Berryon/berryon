import assert from "node:assert/strict";
import test, { after, afterEach } from "node:test";
import { installDomTestGlobals } from "@/lib/dom-test-setup";

const dom = installDomTestGlobals();
const { cleanup, render, fireEvent } = await import("@testing-library/react");
const { LibraryMedia } = await import("./library-media");
afterEach(cleanup);
after(() => dom.restore());

test("a click inserts one item and a locked tile cannot insert", () => {
  const calls: unknown[] = [];
  const tile = (disabled: boolean) => (
    <LibraryMedia
      disabled={disabled}
      label="Insert clip"
      mediaType="image"
      src="https://example.test/media.png"
      onInsert={(point) => calls.push(point)}
    />
  );
  const view = render(tile(false));
  const button = view.getByRole("button", { name: "Insert clip" });
  fireEvent.click(button);
  assert.deepEqual(calls, [undefined]);
  assert.equal(button.getAttribute("draggable"), "true");
  view.rerender(tile(true));
  assert.equal(button.getAttribute("draggable"), "false");
  fireEvent.click(button);
  assert.equal(calls.length, 1);
});
