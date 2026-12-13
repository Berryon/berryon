import assert from "node:assert/strict";
import test, { after, afterEach } from "node:test";
import { installDomTestGlobals } from "@/lib/dom-test-setup";

const dom = installDomTestGlobals();
const { render, fireEvent, cleanup } = await import("@testing-library/react");
const sheets = await import("./sheet");
const dialogs = await import("./dialog");
const alerts = await import("./alert-dialog");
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
