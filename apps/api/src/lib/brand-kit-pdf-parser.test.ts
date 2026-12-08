import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { env } from "../env";

vi.mock("../env", () => ({
  env: {
    AGENT_V2_DEEPSEEK_PROTOCOL: "openai-chat-completions",
    ANTHROPIC_MODEL: "unused",
    DEEPSEEK_API_KEY: "test-key",
    DEEPSEEK_MODEL: "deepseek-flash",
  },
}));

import { createRecognizedPage } from "./brand-kit-extraction";
import { extractBrandKitFromPages } from "./brand-kit-pdf-parser";

const pages = [
  createRecognizedPage(1, "Brand name: Berry Studio\nPrimary color #FF3366\nUse warm light"),
];

function toolCallResponse(args: unknown, name = "extract_brand_kit") {
  return Response.json({
    id: "chatcmpl-1",
    object: "chat.completion",
    created: 1,
    model: "deepseek-flash",
    choices: [
      {
        index: 0,
        finish_reason: "tool_calls",
        message: {
          role: "assistant",
          content: null,
          tool_calls: [
            {
              id: "call-1",
              type: "function",
              function: { name, arguments: JSON.stringify(args) },
            },
          ],
        },
      },
    ],
    usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 },
  });
}

const selection = {
  brandName: { value: "Berry Studio", evidenceId: "p1:m1" },
  primaryColors: [{ candidateId: "p1:m2:c1", name: "" }],
  supportingColors: [],
  preferredGuidelines: [{ text: "Warm light", evidenceIds: ["p1:m3"] }],
  avoidGuidelines: [],
};

beforeEach(() => {
  vi.stubEnv("SELF_HOST_MODE", "false");
  env.DEEPSEEK_API_KEY = "test-key";
  env.DEEPSEEK_BASE_URL = undefined;
  env.DEEPSEEK_MODEL = "deepseek-flash";
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("extractBrandKitFromPages", () => {
  it("extracts through a forced DeepSeek tool call and validates the selection", async () => {
    const fetchMock = vi.fn<typeof fetch>(async () => toolCallResponse(selection));
    vi.stubGlobal("fetch", fetchMock);

    const result = await extractBrandKitFromPages(pages, "en");

    expect(result.brandKit.brandName).toBe("Berry Studio");
    expect(result.brandKit.primaryColors).toEqual([expect.objectContaining({ hex: "#FF3366" })]);
    expect(result.brandKit.guidelineText).toContain("Warm light");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.deepseek.com/chat/completions");
    expect(new Headers(init.headers).get("authorization")).toBe("Bearer test-key");
    const body = JSON.parse(String(init.body));
    expect(body.model).toBe("deepseek-flash");
    expect(body.tool_choice).toEqual({ type: "function", function: { name: "extract_brand_kit" } });
    expect(body.tools).toHaveLength(1);
    expect(body.thinking).toEqual({ type: "disabled" });
  });

  it("rejects a response without the extraction tool call", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>(async () => toolCallResponse({}, "something_else")),
    );

    await expect(extractBrandKitFromPages(pages, "en")).rejects.toThrow();
  });

  it("rejects a selection that does not match the schema", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>(async () => toolCallResponse({ brandName: "Berry" })),
    );

    await expect(extractBrandKitFromPages(pages, "en")).rejects.toThrow();
  });

  it("requires a DeepSeek key on Cloud even when an Anthropic key is configured", async () => {
    env.DEEPSEEK_API_KEY = undefined;
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    await expect(extractBrandKitFromPages(pages, "en")).rejects.toThrow("DEEPSEEK_API_KEY");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
