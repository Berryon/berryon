import assert from "node:assert/strict";
import test, { after } from "node:test";

const nativeFetch = globalThis.fetch;
let fixture: typeof fetch = async () => {
  throw new Error("Unexpected fetch");
};
globalThis.fetch = ((...args: Parameters<typeof fetch>) => fixture(...args)) as typeof fetch;
const { QueryClient } = await import("@tanstack/react-query");
const { signOutAccount } = await import("./sign-out");

after(() => {
  globalThis.fetch = nativeFetch;
});

function requestPath(input: RequestInfo | URL) {
  return new URL(input instanceof Request ? input.url : String(input)).pathname;
}

test("successful sign-out clears account-scoped profile and admin caches", async () => {
  const client = new QueryClient();
  client.setQueryData(["user", "me"], { id: "user-1" });
  client.setQueryData(["admin", "identity", "user-1", "check"], true);
  let method: string | undefined;
  fixture = (async (input, init) => {
    assert.equal(requestPath(input), "/api/auth/sign-out");
    method = init?.method;
    return Response.json({ success: true });
  }) as typeof fetch;
  try {
    assert.equal(await signOutAccount(client), true);
    assert.equal(method, "POST");
    assert.equal(client.getQueryData(["user", "me"]), undefined);
    assert.equal(client.getQueryData(["admin", "identity", "user-1", "check"]), undefined);
  } finally {
    client.clear();
  }
});
