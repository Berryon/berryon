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

test("video tiles keep the icon until there is a decoded frame and reset when the source changes", () => {
  const tile = (src: string) => (
    <LibraryMedia
      src={src}
      mediaType="video"
      label="Insert film"
      title="Morning"
      onInsert={() => {}}
    />
  );
  const view = render(tile("https://media.example.test/a.mp4"));
  const video = view.container.querySelector("video")!;
  assert.ok(video.src.endsWith("#t=0.1"));
  assert.equal(video.dataset.ready, undefined);
  assert.ok(view.container.querySelector("svg"));
  Object.defineProperty(video, "readyState", { value: 2, configurable: true });
  fireEvent.loadedData(video);
  assert.equal(video.dataset.ready, "true");
  view.rerender(tile("https://media.example.test/b.mp4"));
  const other = view.container.querySelector("video")!;
  assert.notEqual(other, video);
  assert.equal(other.dataset.ready, undefined);
  fireEvent.error(other);
  assert.ok(view.container.querySelector('[data-media-thumbnail-fallback="video"]'));
  assert.ok(view.getByText("Morning"));
});
