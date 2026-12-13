import assert from "node:assert/strict";
import test, { after, afterEach } from "node:test";
import { installDomTestGlobals } from "@/lib/dom-test-setup";

const dom = installDomTestGlobals();
const { useState } = await import("react");
const { render, fireEvent, cleanup } = await import("@testing-library/react");
const sheets = await import("./sheet");
const dialogs = await import("./dialog");
const alerts = await import("./alert-dialog");
const popovers = await import("./popover");
const { InlineRenameInput } = await import("./inline-rename-input");
afterEach(cleanup);
after(() => dom.restore());

for (const [label, Root, Content, Title, Description] of [
  ["dialog", dialogs.Dialog, dialogs.DialogContent, dialogs.DialogTitle, dialogs.DialogDescription],
  ["sheet", sheets.Sheet, sheets.SheetContent, sheets.SheetTitle, sheets.SheetDescription],
  [
    "alert",
    alerts.AlertDialog,
    alerts.AlertDialogContent,
    alerts.AlertDialogTitle,
    alerts.AlertDialogDescription,
  ],
] as const)
  test(`${label} delegates only non-composition Escape to the consumer`, () => {
    let calls = 0;
    const view = render(
      <Root defaultOpen>
        <Content
          onEscapeKeyDown={(e) => {
            calls++;
            e.preventDefault();
          }}
        >
          <Title>Title</Title>
          <Description>Description</Description>
          <input />
        </Content>
      </Root>,
    );
    const input = view.getByRole("textbox");
    fireEvent.keyDown(input, { key: "Escape", isComposing: true });
    fireEvent.keyDown(input, { key: "Escape", keyCode: 229 });
    assert.equal(calls, 0);
    fireEvent.keyDown(input, { key: "Escape" });
    assert.equal(calls, 1);
    assert.ok(input.isConnected);
  });

test("InlineRenameInput inside a Popover cancels rename on first Escape and dismisses Popover on second", () => {
  function PopoverWithRename() {
    const [open, setOpen] = useState(true);
    const [editing, setEditing] = useState(true);
    const [name, setName] = useState("Initial");
    return (
      <popovers.Popover open={open} onOpenChange={setOpen}>
        <popovers.PopoverTrigger asChild>
          <button type="button">Trigger</button>
        </popovers.PopoverTrigger>
        <popovers.PopoverContent>
          {editing ? (
            <InlineRenameInput
              name={name}
              label="Rename item"
              maxLength={40}
              className=""
              onRename={setName}
              onDone={() => setEditing(false)}
            />
          ) : (
            <button type="button">{name}</button>
          )}
        </popovers.PopoverContent>
      </popovers.Popover>
    );
  }
  const view = render(<PopoverWithRename />);
  const input = view.getByRole("textbox");
  fireEvent.change(input, { target: { value: "Changed" } });
  fireEvent.keyDown(input, { key: "Escape" });

  assert.equal(view.queryByRole("textbox"), null);
  const dialog = view.getByRole("dialog");
  assert.equal(dialog.dataset.state, "open");
  assert.ok(view.getByRole("button", { name: "Initial" }));

  fireEvent.keyDown(dialog, { key: "Escape" });
  assert.equal(view.queryByRole("dialog"), null);
});
