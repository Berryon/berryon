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
  ])("the %s reviewer includes every category and the shared JSON schema", (_, policy) => {
    expect(policy).toContain("Return only a JSON object");
    for (const category of CONTENT_POLICY_CATEGORIES) expect(policy).toContain(`"${category}"`);
  });

  it("includes Avoid exclusion guidance only on the request reviewer", () => {
    expect(GENERATION_REQUEST_POLICY).toContain('"Avoid:"');
    expect(GENERATION_IMAGE_POLICY).not.toContain('"Avoid:"');
  });
});
