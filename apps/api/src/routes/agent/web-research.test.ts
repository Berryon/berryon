import { expect, it } from "vitest";
import { isPublicWebUrl, readWebResponseJson } from "./web-research";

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
  "https://example.com/page?X-Amz-Signature=secret",
  "https://example.com/page?X-Goog-Credential=secret",
  "https://example.com/page?access_token=secret",
  "https://example.com/page?api_key=secret",
])("rejects private or credential-bearing addresses: %s", (url) => {
  expect(isPublicWebUrl(url)).toBe(false);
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
