import assert from "node:assert/strict";
import test from "node:test";
import { LoadingScreen } from "./loading-screen";

type ReactLikeElement = {
  type?: unknown;
  props?: Record<string, unknown>;
};

function collectElements(value: unknown, matches: (element: ReactLikeElement) => boolean) {
  const found: ReactLikeElement[] = [];

  function visit(node: unknown) {
    if (!node || typeof node !== "object") return;

    const element = node as ReactLikeElement;
    if (matches(element)) {
      found.push(element);
    }

    const children = element.props?.children;
    if (Array.isArray(children)) {
      children.forEach(visit);
      return;
    }

    visit(children);
  }

  visit(value);
  return found;
}

test("LoadingScreen renders the Berryon light loader with a spinner fallback", () => {
  const element = LoadingScreen() as ReactLikeElement;

  assert.equal(element.type, "output");
  assert.equal(element.props?.["aria-label"], "Loading Berryon");

  const lottieElements = collectElements(
    element,
    (child) => child.props?.src === "/animations/berryon-loader-light.json",
  );
  assert.equal(lottieElements.length, 1);
  assert.equal(lottieElements[0]?.props?.loop, true);
  assert.equal(lottieElements[0]?.props?.autoplay, true);

  const fallbackElements = collectElements(
    element,
    (child) =>
      child.props?.["aria-hidden"] === true && child.props?.className === "berryon-loader-fallback",
  );
  assert.equal(fallbackElements.length, 1);
});
