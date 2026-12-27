import assert from "node:assert/strict";
import test from "node:test";
import { inspirationPreview, rememberInspirationPreviews } from "./inspiration-previews";

test("temporary previews accept only DeepSeek proxy links and bound the cache", () => {
  const id = crypto.randomUUID(),
    url = "https://search-image.deepseeksvc.com/image/k1.example";
  rememberInspirationPreviews([{ id, url: "https://example.com/image/a" }]);
  assert.equal(inspirationPreview(id), undefined);
  rememberInspirationPreviews([{ id, url }]);
  assert.equal(inspirationPreview(id), url);
  for (let i = 0; i < 80; i++) rememberInspirationPreviews([{ id: crypto.randomUUID(), url }]);
  assert.equal(inspirationPreview(id), undefined);
});
