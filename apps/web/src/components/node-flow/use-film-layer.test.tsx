import assert from "node:assert/strict";
import test, { after, afterEach } from "node:test";
import { useRef } from "react";
import { installDomTestGlobals } from "@/lib/dom-test-setup";

const dom = installDomTestGlobals();
const { cleanup, fireEvent, render } = await import("@testing-library/react");
const { useFilmLayer } = await import("./use-film-layer");

afterEach(cleanup);
after(() => dom.restore());

function Layer({ open, onEscape }: { open: boolean; onEscape: () => void }) {
  const layer = useRef<HTMLElement>(null);
  useFilmLayer(open, { layer, onEscape });
  return (
    <>
      <button type="button">opener</button>
      <input aria-label="composer" />
      {open && (
        <section ref={layer}>
          <div data-film-workspace tabIndex={-1} />
        </section>
      )}
    </>
  );
}

test("focus moves in and back, but never out of a text field being typed in", () => {
  const { getByRole, rerender, container } = render(<Layer open={false} onEscape={() => {}} />);
  const opener = getByRole("button");
  opener.focus();
  rerender(<Layer open onEscape={() => {}} />);
  assert.equal(document.activeElement, container.querySelector("[data-film-workspace]"));
  rerender(<Layer open={false} onEscape={() => {}} />);
  assert.equal(document.activeElement, opener);

  const input = getByRole("textbox");
  input.focus();
  rerender(<Layer open onEscape={() => {}} />);
  assert.equal(document.activeElement, input);
  rerender(<Layer open={false} onEscape={() => {}} />);
  assert.equal(document.activeElement, input);
});

test("Escape counts once, inside the layer or after focus was lost", () => {
  let escapes = 0;
  const { getByRole, container } = render(<Layer open onEscape={() => escapes++} />);
  const workspace = container.querySelector("[data-film-workspace]")!;
  fireEvent.keyDown(getByRole("textbox"), { key: "Escape" });
  fireEvent.keyDown(workspace, { key: "Escape", isComposing: true, keyCode: 229 });
  assert.equal(escapes, 0);
  fireEvent.keyDown(workspace, { key: "Escape" });
  fireEvent.keyDown(document.body, { key: "Escape" });
  fireEvent.keyDown(document.body, { key: "Escape", repeat: true });
  assert.equal(escapes, 2);
});

test("canvas paste cannot run behind the layer", () => {
  let pasted = 0;
  const paste = () => pasted++;
  window.addEventListener("paste", paste);
  const { container } = render(<Layer open onEscape={() => {}} />);
  fireEvent.paste(document.body);
  assert.equal(pasted, 0);
  fireEvent.paste(container.querySelector("input")!);
  assert.equal(pasted, 1);
  window.removeEventListener("paste", paste);
});
