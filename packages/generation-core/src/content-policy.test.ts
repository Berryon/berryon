import { describe, expect, it } from "vitest";
import {
  CONTENT_POLICY_CATEGORIES,
  contentPolicyVerdict,
  GENERATION_IMAGE_POLICY,
  GENERATION_REQUEST_POLICY,
} from "./content-policy";

const none = { nudity: false, sexual: false, "sexual/minors": false };

describe("content policy", () => {
  it("puts child safety first, then sexual content, then nudity", () => {
    expect(contentPolicyVerdict(none)).toBeNull();
    expect(contentPolicyVerdict({ ...none, nudity: true })).toBe("nudity");
    expect(contentPolicyVerdict({ ...none, nudity: true, sexual: true })).toBe("sexual");
    expect(contentPolicyVerdict({ nudity: true, sexual: true, "sexual/minors": true })).toBe(
      "sexual_minors",
    );
  });

  it.each([
    ["request", GENERATION_REQUEST_POLICY],
    ["image", GENERATION_IMAGE_POLICY],
  ])(
    "the %s reviewer refuses nudity in any framing and answers in the shared schema",
    (_, policy) => {
      expect(policy).toContain("implied nude");
      expect(policy).toContain("silhouette");
      for (const category of CONTENT_POLICY_CATEGORIES) expect(policy).toContain(`"${category}"`);
    },
  );

  it("lets only the request reviewer read the user's own message and exclusions", () => {
    expect(GENERATION_REQUEST_POLICY).toContain("user's own message");
    expect(GENERATION_REQUEST_POLICY).toContain('"Avoid:"');
    expect(GENERATION_IMAGE_POLICY).not.toContain("user's own message");
  });
});
