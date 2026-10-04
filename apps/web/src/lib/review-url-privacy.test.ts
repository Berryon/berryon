import assert from "node:assert/strict";
import test from "node:test";
import { isReviewUrl, sanitizeReviewUrl } from "./review-url-privacy";

test("sanitizes review invitation path tokens and project query tokens", () => {
  assert.equal(
    sanitizeReviewUrl("https://app.berryon.art/review/invite/email-secret?token=duplicate#open"),
    "https://app.berryon.art/review/invite/[redacted]",
  );
  assert.equal(
    sanitizeReviewUrl(
      "/review/project/project-1?mode=comment&%74oken=encoded-secret&token=second-secret#thread",
    ),
    "/review/project/project-1",
  );
});

test("recognizes review URLs without changing ordinary URLs", () => {
  const ordinaryUrl = "/projects/project-1?token=ordinary-filter";
  assert.equal(isReviewUrl("/review/project/project-1?token=secret"), true);
  assert.equal(isReviewUrl("/review/invite/secret"), true);
  assert.equal(isReviewUrl(ordinaryUrl), false);
  assert.equal(sanitizeReviewUrl(ordinaryUrl), ordinaryUrl);
});
