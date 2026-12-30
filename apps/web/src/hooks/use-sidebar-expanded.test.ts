import assert from "node:assert/strict";
import test, { after, afterEach } from "node:test";
import { installDomTestGlobals } from "@/lib/dom-test-setup";

const dom = installDomTestGlobals();
const { act, cleanup, renderHook } = await import("@testing-library/react");
const { useSidebarExpanded } = await import("./use-sidebar-expanded");
afterEach(() => {
  cleanup();
  window.localStorage.clear();
});
after(() => dom.restore());

test("the sidebar starts open and remembers being collapsed", () => {
  const first = renderHook(() => useSidebarExpanded());
  assert.equal(first.result.current[0], true);
  act(() => first.result.current[1](false));
  assert.equal(first.result.current[0], false);
  assert.equal(renderHook(() => useSidebarExpanded()).result.current[0], false);
});

test("each storage key keeps its own choice", () => {
  const one = renderHook(() => useSidebarExpanded("one"));
  act(() => one.result.current[1](false));
  assert.equal(renderHook(() => useSidebarExpanded("two")).result.current[0], true);
});
