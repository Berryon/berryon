import assert from "node:assert/strict";
import test, { after, afterEach } from "node:test";
import { installDomTestGlobals } from "@/lib/dom-test-setup";

const dom = installDomTestGlobals();
const { cleanup, render, fireEvent } = await import("@testing-library/react");
const { NodeFlowSearch } = await import("./node-search");
afterEach(cleanup);
after(() => dom.restore());

test("Find belongs to the canvas except while another surface or text field owns the keyboard", () => {
  const opens: boolean[] = [];
  const view = render(
    <>
      <NodeFlowSearch
        open={false}
        nodes={[]}
        onLocate={() => {}}
        onOpenChange={(open) => opens.push(open)}
      />
      <input aria-label="Title" />
    </>,
  );
  const event = { key: "f", ctrlKey: true };
  fireEvent.keyDown(view.getByRole("textbox"), event);
  fireEvent.keyDown(document.body, { ...event, keyCode: 229 });
  fireEvent.keyDown(document.body, { ...event, repeat: true });
  const dialog = document.createElement("div");
  dialog.dataset.state = "open";
  dialog.setAttribute("role", "dialog");
  document.body.append(dialog);
  fireEvent.keyDown(document.body, event);
  dialog.remove();
  assert.deepEqual(opens, []);
  assert.equal(fireEvent.keyDown(document.body, event), false);
  assert.equal(fireEvent.keyDown(document.body, { key: "F", metaKey: true }), false);
  assert.deepEqual(opens, [true, true]);
});
