import { expect, it, vi } from "vitest";
import { createAccountClient } from "./account-client";

function setup(status: number, body: unknown) {
  const fetch = vi.fn(async () => ({
    status,
    body: typeof body === "string" ? body : JSON.stringify(body),
  }));
  const client = createAccountClient({ apiOrigin: "https://api.test", appVersion: "2.0.0", fetch });
  return { client, fetch };
}
const user = { id: "u", email: "u@example.com" };

it("sends the token only in the authorization header", async () => {
  const { client, fetch } = setup(200, { success: true, data: { user, balanceMicroUsd: 0 } });
  expect(await client.me("abc")).toEqual({
    ok: true,
    user: { ...user, name: null, image: null },
    balanceMicroUsd: 0,
  });
  expect(fetch).toHaveBeenCalledWith(
    "https://api.test/api/_cloud/desktop/me",
    expect.objectContaining({
      headers: {
        Accept: "application/json",
        Authorization: "Bearer abc",
        "X-Berryon-Desktop-Version": "2.0.0",
      },
    }),
  );
});

it.each([
  [200, "<html>portal</html>"],
  [200, { success: true, data: { user: { id: 4 } } }],
  [401, "<html>portal</html>"],
  [401, { success: false, error: { code: "UNAUTHORIZED" } }],
  [403, { success: false, error: { code: "DESKTOP_TOKEN_INVALID" } }],
  [500, { success: false, error: { code: "ACCOUNT_BLOCKED" } }],
])("treats an unclear reply %s as unavailable", async (status, body) => {
  expect(await setup(status, body).client.me("abc")).toEqual({ ok: false, reason: "unavailable" });
});

it("keeps the balance unknown when the server omits it", async () => {
  const { client } = setup(200, { success: true, data: { user, balanceMicroUsd: "12" } });
  expect(await client.me("abc")).toMatchObject({ ok: true, balanceMicroUsd: null });
});

it("rejects a token that cannot be sent as a header", async () => {
  const { client } = setup(200, { success: true, data: { token: "a\r\nb", user } });
  const grant = { code: "c", verifier: "v", deviceName: "Mac", platform: "darwin" };
  expect(await client.exchange(grant, new AbortController().signal)).toEqual({
    ok: false,
    error: "network",
  });
});

it("stops waiting for a silent server", async () => {
  const client = createAccountClient({
    apiOrigin: "https://api.test",
    appVersion: "2.0.0",
    timeoutMs: 20,
    fetch: (_url, { signal }) =>
      new Promise((_resolve, reject) =>
        signal.addEventListener("abort", () => reject(signal.reason)),
      ),
  });
  expect(await client.me("abc")).toEqual({ ok: false, reason: "unavailable" });
  await client.signOut("abc");
});
