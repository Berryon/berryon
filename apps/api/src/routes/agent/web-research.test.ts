import { expect, it, vi } from "vitest";
import { appLogger } from "../../lib/logger";
import {
  includeAgentWebResearch,
  isAgentWebResearchEnabled,
  isPublicWebUrl,
  readWebResponseJson,
} from "./web-research";

it.each([
  "https://example.com/article?lang=zh#details",
  "https://api-docs.deepseek.com/guides/search/",
  "http://8.8.8.8/",
  "https://[2606:4700:4700::1111]/",
])("allows public web addresses: %s", (url) => {
  expect(isPublicWebUrl(url)).toBe(true);
});

it.each([
  "not a url",
  "file:///etc/passwd",
  "ftp://example.com",
  "https://user:secret@example.com",
  "http://localhost",
  "http://localhost.",
  "http://api.berryon.localhost",
  "https://intranet",
  "http://printer.local",
  "http://host.internal",
  "http://router.home.arpa",
  "http://127.0.0.1",
  "http://127.1",
  "http://2130706433",
  "http://0x7f000001",
  "http://10.1.2.3",
  "http://172.16.0.1",
  "http://192.168.1.1",
  "http://169.254.169.254",
  "http://100.64.0.1",
  "http://0.0.0.0",
  "http://224.0.0.1",
  "http://[::]",
  "http://[::1]",
  "http://[::ffff:127.0.0.1]",
  "http://[::ffff:10.0.0.1]",
  "http://[fc00::1]",
  "http://[fe80::1]",
  "http://[64:ff9b::7f00:1]",
  "http://[64:ff9b::127.0.0.1]",
  "http://[64:ff9b::808:808]",
  "http://[2002:7f00:1::]",
  "http://[2002:808:808::]",
  "https://example.com/page?X-Amz-Signature=secret",
  "https://example.com/page?X-Goog-Credential=secret",
  "https://example.com/page?access_token=secret",
  "https://example.com/page?api_key=secret",
])("rejects private or credential-bearing addresses: %s", (url) => {
  expect(isPublicWebUrl(url)).toBe(false);
});

it("enables web research for an official host with a key, and disables it otherwise", () => {
  expect(isAgentWebResearchEnabled({ apiKey: "key" })).toBe(true);
  expect(isAgentWebResearchEnabled({ apiKey: "key", baseUrl: undefined })).toBe(true);
  expect(
    isAgentWebResearchEnabled({ apiKey: "key", baseUrl: "https://api.deepseek.com/v1/" }),
  ).toBe(true);
  expect(isAgentWebResearchEnabled({ apiKey: undefined })).toBe(false);
  expect(isAgentWebResearchEnabled({ apiKey: "" })).toBe(false);
  expect(
    isAgentWebResearchEnabled({ apiKey: "key", baseUrl: "https://deepseek.example/v1/" }),
  ).toBe(false);
  expect(
    isAgentWebResearchEnabled({ apiKey: "key", baseUrl: "https://api.deepseek.com.evil.test/v1" }),
  ).toBe(false);
});

it("logs one warning when a non-official base URL disables web research", () => {
  const warn = vi.spyOn(appLogger, "warn");
  const warning = { warned: false };
  const config = { apiKey: "key", baseUrl: "https://deepseek.example/v1/" };
  try {
    expect(
      includeAgentWebResearch({ apiKey: "key", baseUrl: "https://api.deepseek.com" }, warning),
    ).toBe(true);
    expect(includeAgentWebResearch(config, warning)).toBe(false);
    expect(includeAgentWebResearch(config, warning)).toBe(false);
    expect(
      includeAgentWebResearch({ apiKey: undefined, baseUrl: "https://proxy.example" }, warning),
    ).toBe(false);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0]?.[0]).toMatchObject({ deepseekBaseHost: "deepseek.example" });
    expect(warn.mock.calls[0]?.[1]).toContain("api.deepseek.com");
    expect(warn.mock.calls[0]?.[1]).toContain("DEEPSEEK_BASE_URL");
  } finally {
    warn.mockRestore();
  }
});

it("bounds streamed responses and cancels oversized bodies", async () => {
  let cancelled = false;
  let chunks = 0;
  const response = new Response(
    new ReadableStream({
      pull(controller) {
        chunks += 1;
        controller.enqueue(new Uint8Array(600_000));
      },
      cancel() {
        cancelled = true;
      },
    }),
  );
  await expect(readWebResponseJson(response)).rejects.toThrow("Oversized web response");
  expect(cancelled).toBe(true);
  expect(chunks).toBeLessThanOrEqual(3);
  await expect(readWebResponseJson(Response.json({ title: "ok" }))).resolves.toEqual({
    title: "ok",
  });
});
