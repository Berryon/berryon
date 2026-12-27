import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { fetchWithRequestIntegrity } from "./request-integrity";

describe("fetchWithRequestIntegrity", () => {
  it("forwards requests directly to the underlying fetch implementation by default", async () => {
    const calls: Array<{ input: RequestInfo | URL; init?: RequestInit }> = [];
    const expected = new Response(JSON.stringify({ ok: true }), { status: 200 });
    const mockFetch: typeof fetch = async (input, init) => {
      calls.push({ input, init });
      return expected;
    };

    const res = await fetchWithRequestIntegrity(
      "https://api.example.test/api/test",
      { method: "POST", body: "{}" },
      mockFetch,
    );

    assert.equal(res, expected);
    assert.equal(calls.length, 1);
    assert.equal(calls[0]?.input, "https://api.example.test/api/test");
    assert.equal(calls[0]?.init?.method, "POST");
    assert.equal(calls[0]?.init?.body, "{}");
  });
});
