import assert from "node:assert/strict";
import test, { after, afterEach } from "node:test";
import { installDomTestGlobals } from "@/lib/dom-test-setup";

const dom = installDomTestGlobals();
const { act, cleanup, renderHook } = await import("@testing-library/react");
const { isChatAtBottom, useChatFollow } = await import("./use-chat-follow");
afterEach(cleanup);
after(() => dom.restore());

test("only a reader near the newest message counts as following", () => {
  assert.equal(isChatAtBottom({ scrollHeight: 1000, scrollTop: 560, clientHeight: 400 }), true);
  assert.equal(isChatAtBottom({ scrollHeight: 1000, scrollTop: 500, clientHeight: 400 }), false);
});

test("a scroll request jumps to the newest message and resumes following", () => {
  const { result, rerender } = renderHook(
    ({ request }: { request: number }) => useChatFollow(false, request),
    { initialProps: { request: 0 } },
  );
  const scroller = { scrollHeight: 900, scrollTop: 0 } as HTMLDivElement;
  (result.current.scrollRef as { current: HTMLDivElement }).current = scroller;
  rerender({ request: 1 });
  assert.equal(scroller.scrollTop, 0);
  act(() => result.current.jumpToBottom());
  assert.equal(scroller.scrollTop, 900);
  assert.equal(result.current.isFollowEnabled, true);
  const at = (scrollTop: number, scrollHeight = 900) =>
    act(() => result.current.followScroll({ scrollTop, scrollHeight, clientHeight: 400 }));
  at(500);
  at(500, 1400);
  assert.equal(result.current.isFollowEnabled, true, "new content alone keeps following");
  at(300, 1400);
  assert.equal(result.current.isFollowEnabled, false, "scrolling up stops following");
  at(600, 1400);
  assert.equal(result.current.isFollowEnabled, false);
  at(1000, 1400);
  assert.equal(result.current.isFollowEnabled, true);
});
