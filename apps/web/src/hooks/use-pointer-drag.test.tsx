import assert from "node:assert/strict";
import test, { after, afterEach } from "node:test";
import { installDomTestGlobals } from "@/lib/dom-test-setup";
import { usePointerDrag } from "./use-pointer-drag";

const dom = installDomTestGlobals();
const { render, fireEvent, cleanup } = await import("@testing-library/react");
afterEach(cleanup);
after(() => dom.restore());
for (const action of ["up", "cancel", "lost", "blur", "unmount", "switch"])
  test(`only the original pointer can finish a drag: ${action}`, () => {
    const calls: string[] = [];
    function Surface({ scope }: { scope: string }) {
      const begin = usePointerDrag(scope);
      return (
        <button
          type="button"
          onPointerDown={(e) =>
            begin(e, {
              move: () => calls.push("move"),
              finish: () => calls.push("finish"),
              cancel: () => calls.push("cancel"),
            })
          }
        >
          Draw
        </button>
      );
    }
    const view = render(<Surface scope="box" />);
    const b = view.getByRole("button");
    const pointer = { pointerId: 7 };
    fireEvent.pointerDown(b, pointer);
    fireEvent.pointerMove(b, { pointerId: 8 });
    fireEvent.pointerUp(b, { pointerId: 8 });
    fireEvent.pointerMove(b, pointer);
    if (action === "up") fireEvent.pointerUp(b, pointer);
    if (action === "cancel") fireEvent.pointerCancel(b, pointer);
    if (action === "lost") fireEvent(b, new window.PointerEvent("lostpointercapture", pointer));
    if (action === "blur") fireEvent(window, new window.Event("blur"));
    if (action === "switch") view.rerender(<Surface scope="pin" />);
    if (action === "unmount") view.unmount();
    fireEvent.pointerMove(document.body, pointer);
    fireEvent.pointerUp(document.body, pointer);
    assert.deepEqual(calls, ["move", action === "up" ? "finish" : "cancel"]);
  });

test("pointer capture errors do not leak listeners or wedge subsequent drags", () => {
  const calls: string[] = [];
  function Surface() {
    const begin = usePointerDrag("box");
    return (
      <button
        type="button"
        onPointerDown={(e) =>
          begin(e, {
            move: () => calls.push("move"),
            finish: () => calls.push("finish"),
            cancel: () => calls.push("cancel"),
          })
        }
      >
        Draw
      </button>
    );
  }
  const view = render(<Surface />);
  const b = view.getByRole("button") as HTMLButtonElement;
  b.setPointerCapture = () => {
    throw new DOMException("No active pointer", "NotFoundError");
  };
  fireEvent.pointerDown(b, { pointerId: 1 });
  fireEvent.pointerMove(b, { pointerId: 1 });
  fireEvent.pointerUp(b, { pointerId: 1 });
  fireEvent.pointerDown(b, { pointerId: 2 });
  fireEvent.pointerUp(b, { pointerId: 2 });
  assert.deepEqual(calls, ["move", "finish", "finish"]);
});
