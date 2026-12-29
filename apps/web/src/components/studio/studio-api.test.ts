import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isReusableBerryonMediaUrl } from "./studio-api";

describe("studio-api", () => {
  it("accepts only clean HTTPS Berryon CDN URLs without query or hash", () => {
    assert.equal(
      isReusableBerryonMediaUrl("https://img.berryon.ai/generation-results/user-1/img.png"),
      true,
    );
    assert.equal(
      isReusableBerryonMediaUrl("https://img.berryon.ai/marketing/samples/abc/demo/sample.webp"),
      true,
    );
    assert.equal(
      isReusableBerryonMediaUrl("http://img.berryon.ai/generation-results/user-1/img.png"),
      false,
    );
    assert.equal(
      isReusableBerryonMediaUrl("https://img.berryon.ai/generation-results/user-1/img.png?v=1"),
      false,
    );
    assert.equal(
      isReusableBerryonMediaUrl("https://img.berryon.ai/generation-results/user-1/img.png#frag"),
      false,
    );
    assert.equal(isReusableBerryonMediaUrl("https://img.berryon.ai/"), false);
    assert.equal(isReusableBerryonMediaUrl("https://evil.example/img.png"), false);
    assert.equal(isReusableBerryonMediaUrl("data:image/png;base64,AAAA"), false);
    assert.equal(isReusableBerryonMediaUrl("not-a-url"), false);
  });

  it("keeps a self-hosted installation's own media, including local HTTP storage", () => {
    const local = "http://localhost:8080/media/generation-results/task-1/0";
    assert.equal(isReusableBerryonMediaUrl(local, true), true);
    assert.equal(isReusableBerryonMediaUrl(local, false), false);
    assert.equal(isReusableBerryonMediaUrl("blob:http://localhost:8080/a", true), false);
    assert.equal(isReusableBerryonMediaUrl("data:image/png;base64,AAAA", true), false);
  });
});
