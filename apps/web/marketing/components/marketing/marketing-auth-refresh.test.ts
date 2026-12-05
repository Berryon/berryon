import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";
import { transformSync } from "esbuild";
import { parseSync, Visitor } from "oxc-parser";

// Execute the actual callbacks without mounting the runners' unrelated generation UI.
function loadCallbacks(filename: string, context: Record<string, unknown>) {
  const source = readFileSync(new URL(filename, import.meta.url), "utf8");
  const parsed = parseSync(filename, source);
  assert.deepEqual(parsed.errors, []);
  const callbacks = new Map<string, string>();
  new Visitor({
    VariableDeclarator(node) {
      if (
        node.id.type !== "Identifier" ||
        !["handleAuthenticated", "handleAuthOpenChange"].includes(node.id.name) ||
        node.init?.type !== "CallExpression"
      )
        return;
      const callback = node.init.arguments[0];
      assert.ok(callback);
      callbacks.set(node.id.name, source.slice(callback.start, callback.end));
    },
  }).visit(parsed.program);
  const evaluate = (name: string) => {
    const callback = callbacks.get(name);
    assert.ok(callback, `${filename}: missing ${name}`);
    const { code } = transformSync(`(${callback})`, { loader: "tsx", target: "es2022" });
    return runInNewContext(code, context);
  };
  return {
    authenticated: evaluate("handleAuthenticated") as () => Promise<void>,
    close: evaluate("handleAuthOpenChange") as (open: boolean) => void,
  };
}

for (const filename of ["MarketingToolRunner.tsx", "FixedImageOperationTool.tsx"]) {
  for (const scenario of ["success", "cancel", "unmount", "new-attempt", "continuation"]) {
    test(`${filename}: auth refresh respects ${scenario}`, async () => {
      const attempt = scenario === "continuation" ? null : "attempt-1";
      const pendingGenerateAttemptRef = { current: attempt };
      const authenticatedCloseRef = { current: false };
      const mountedRef = { current: true };
      let storedToken = attempt;
      let finishRefresh: () => void = () => assert.fail("refresh did not start");
      const refresh = new Promise<void>((resolve) => {
        finishRefresh = resolve;
      });
      const callbacks = loadCallbacks(filename, {
        pendingGenerateAttemptRef,
        authenticatedCloseRef,
        mountedRef,
        pendingGenerateKey: "pending-generate",
        refetch: () => refresh,
        removeStorage: () => {
          storedToken = null;
        },
        setAuthModalOpen: () => {},
        trackMarketingToolEvent: () => {},
      });

      const completion = callbacks.authenticated();
      assert.equal(authenticatedCloseRef.current, false, "refresh is not login completion");
      if (scenario === "cancel" || scenario === "new-attempt") callbacks.close(false);
      if (scenario === "unmount") {
        mountedRef.current = false;
        pendingGenerateAttemptRef.current = null;
        storedToken = null;
      }
      if (scenario === "new-attempt") {
        pendingGenerateAttemptRef.current = "attempt-2";
        storedToken = "attempt-2";
      }
      finishRefresh();
      await completion;

      const accepted = scenario === "success" || scenario === "continuation";
      assert.equal(authenticatedCloseRef.current, accepted);
      if (scenario === "new-attempt") {
        assert.equal(storedToken, "attempt-2", "stale refresh cannot approve the new attempt");
      } else {
        callbacks.close(false);
        assert.equal(storedToken, scenario === "success" ? "attempt-1" : null);
        assert.equal(pendingGenerateAttemptRef.current, storedToken);
      }
    });
  }
}
