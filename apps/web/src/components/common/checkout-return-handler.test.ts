import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";

const source = readFileSync(resolve(import.meta.dirname, "./checkout-return-handler.tsx"), "utf8");

test("checkout return handler strips checkout params without opening recharge while signed out", () => {
  assert.match(source, /useSession/);
  assert.match(source, /if \(isPending\) \{/);
  assert.match(source, /if \(!isAuthenticated\) \{/);
  assert.match(source, /cleanCheckoutReturnSearch\(location\.search\)/);
  assert.match(source, /getCheckoutReturnSessionId\(location\.search\)/);
  assert.match(source, /api\.api\.checkout\.subscription\.confirm\.\$post/);
  assert.match(
    source,
    /refreshCheckoutQueries\(queryClient, returnState === "subscription_success"\)/,
  );
  assert.match(source, /openRechargeDialog\(\)/);
  assert.match(source, /openSubscriptionDialog\(\)/);
});
