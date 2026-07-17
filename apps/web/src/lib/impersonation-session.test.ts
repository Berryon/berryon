import assert from "node:assert/strict";
import test from "node:test";

const modulePath = "./impersonation-session";

async function loadHelper() {
  return import(modulePath).catch(() => null) as Promise<{
    getImpersonationState?: (session: unknown) => unknown;
  } | null>;
}

test("getImpersonationState exposes the actor id and target email", async () => {
  const helperModule = await loadHelper();
  assert.equal(typeof helperModule?.getImpersonationState, "function");
  if (!helperModule?.getImpersonationState) return;

  assert.deepEqual(
    helperModule.getImpersonationState({
      session: { impersonatedBy: "admin-1" },
      user: { email: "target@example.com" },
    }),
    { adminUserId: "admin-1", targetEmail: "target@example.com" },
  );
});

test("getImpersonationState returns null outside impersonation", async () => {
  const helperModule = await loadHelper();
  assert.equal(typeof helperModule?.getImpersonationState, "function");
  if (!helperModule?.getImpersonationState) return;

  assert.equal(helperModule.getImpersonationState(null), null);
  assert.equal(helperModule.getImpersonationState({ session: {}, user: {} }), null);
});
