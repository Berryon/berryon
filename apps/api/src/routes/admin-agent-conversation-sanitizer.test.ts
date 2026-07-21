import { describe, expect, it } from "vitest";
import { sanitizeAgentConversationValue } from "./admin-agent-conversation-sanitizer";

describe("sanitizeAgentConversationValue", () => {
  it("redacts normalized secret keys, signed URL parameters, and data URLs recursively", () => {
    const result = sanitizeAgentConversationValue({
      "x-api-key": "lower-header-secret",
      "X-API-Key": "upper-header-secret",
      nested: {
        authorization: "Bearer nested-secret",
        input_tokens: 9,
        signedUrl: "https://blob.example.com/item?size=large&X-Amz-Signature=url-secret",
      },
      inline: "prefix data:image/png;base64,data-secret suffix",
    });

    expect(result).toMatchObject({
      "x-api-key": "[REDACTED]",
      "X-API-Key": "[REDACTED]",
      nested: {
        authorization: "[REDACTED]",
        input_tokens: 9,
      },
      inline: "prefix [REDACTED_DATA_URL] suffix",
    });
    expect(JSON.stringify(result)).not.toMatch(
      /lower-header-secret|upper-header-secret|nested-secret|url-secret|data-secret/,
    );
    expect((result as { nested: { signedUrl: string } }).nested.signedUrl).toContain("size=large");
  });

  it("keeps malformed URL text while redacting an embedded data URL", () => {
    expect(
      sanitizeAgentConversationValue("http:// bad data:image/png;base64,malformed-data-secret"),
    ).toBe("http:// bad [REDACTED_DATA_URL]");
  });
});
