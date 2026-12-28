import assert from "node:assert/strict";
import test from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { ExamplePager, wrapExampleIndex } from "./example-pager";

const render = (count: number, showCount?: boolean) =>
  renderToStaticMarkup(
    <ExamplePager
      index={0}
      count={count}
      onIndexChange={() => undefined}
      previousLabel="Previous"
      nextLabel="Next"
      showCount={showCount}
    >
      <p>Stage</p>
    </ExamplePager>,
  );

test("paging wraps at both ends", () => {
  assert.equal(wrapExampleIndex(-1, 3), 2);
  assert.equal(wrapExampleIndex(3, 3), 0);
  assert.equal(wrapExampleIndex(1, 3), 1);
  assert.equal(wrapExampleIndex(1, 0), 0);
});

test("a single example shows no paging controls", () => {
  assert.doesNotMatch(render(1), /<button/);
  assert.match(render(1), /Stage/);
});

test("several examples show both arrows and the position", () => {
  const html = render(2);
  assert.match(html, /aria-label="Previous"/);
  assert.match(html, /aria-label="Next"/);
  assert.match(html, /1 \/ 2/);
});

test("the position can be hidden when the caller already labels examples", () => {
  const html = render(2, false);
  assert.match(html, /aria-label="Next"/);
  assert.doesNotMatch(html, /1 \/ 2/);
});
