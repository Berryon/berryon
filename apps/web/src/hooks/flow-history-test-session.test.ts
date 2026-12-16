import assert from "node:assert/strict";
import test, { after } from "node:test";
import { installDomTestGlobals } from "@/lib/dom-test-setup";

const dom = installDomTestGlobals();
const { renderHook } = await import("@testing-library/react");
const { useSession } = await import("@/lib/auth-client");
const { setTestSessionUser } = await import("./flow-history-test-session");

after(() => dom.restore());

test("the pinned test session is what useSession reports, and it can be cleared", () => {
  setTestSessionUser("user-x");
  const { result } = renderHook(() => useSession().data?.user.id ?? null);
  assert.equal(result.current, "user-x");
  setTestSessionUser("user-y");
  assert.equal(result.current, "user-y");
  setTestSessionUser(null);
  assert.equal(result.current, null);
});
