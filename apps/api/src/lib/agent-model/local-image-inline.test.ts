import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { withLocalImages } from "./local-image-inline";

const LOCAL = "http://127.0.0.1:4100/media/users/u1/a.png";
const REMOTE = "https://example.com/a.png";
const DATA = "data:image/png;base64,QUJD";

async function send(body: unknown, resolve = vi.fn(async () => DATA)) {
  const transport = vi.fn(async (_input: unknown, _init?: RequestInit) => new Response("{}"));
  await withLocalImages(transport as unknown as typeof fetch, resolve)("https://model.test", {
    method: "POST",
    body: JSON.stringify(body),
  });
  return { sent: JSON.parse(transport.mock.calls[0]?.[1]?.body as string), resolve };
}

describe("withLocalImages", () => {
  beforeEach(() => {
    vi.stubEnv("S3_PUBLIC_URL", "http://127.0.0.1:4100/media");
  });
  afterEach(() => vi.unstubAllEnvs());

  it("inlines local images for every request format and reads each file once", async () => {
    const { sent, resolve } = await send({
      messages: [
        { content: [{ type: "image_url", image_url: { url: LOCAL, detail: "high" } }] },
        { content: [{ type: "image", source: { type: "url", url: LOCAL } }] },
        {
          content: [
            {
              type: "tool_result",
              content: [{ type: "image", source: { type: "url", url: LOCAL } }],
            },
          ],
        },
      ],
      input: [{ content: [{ type: "input_image", image_url: LOCAL }] }],
    });
    const source = { type: "base64", media_type: "image/png", data: "QUJD" };
    expect(sent.messages[0].content[0].image_url).toEqual({ url: DATA, detail: "high" });
    expect(sent.messages[1].content[0].source).toEqual(source);
    expect(sent.messages[2].content[0].content[0].source).toEqual(source);
    expect(sent.input[0].content[0].image_url).toBe(DATA);
    expect(resolve).toHaveBeenCalledTimes(1);
  });

  it("leaves remote images and plain text alone", async () => {
    const body = {
      messages: [
        {
          content: [
            { type: "text", text: LOCAL },
            { type: "image_url", image_url: { url: REMOTE } },
          ],
        },
      ],
    };
    const { sent, resolve } = await send(body);
    expect(sent).toEqual(body);
    expect(resolve).not.toHaveBeenCalled();
  });

  it("keeps the newest images when a long conversation has too many", async () => {
    const urls = [1, 2, 3].map((n) => `http://127.0.0.1:4100/media/users/u1/${n}.png`);
    const large = `data:image/png;base64,${"A".repeat(10 * 1024 * 1024)}`;
    const { sent } = await send(
      { messages: [{ content: urls.map((url) => ({ type: "image_url", image_url: { url } })) }] },
      vi.fn(async () => large),
    );
    const types = sent.messages[0].content.map((part: { type: string }) => part.type);
    expect(types).toEqual(["text", "image_url", "image_url"]);
  });

  it("keeps the turn going when an image can no longer be read", async () => {
    const { sent } = await send(
      { messages: [{ content: [{ type: "image_url", image_url: { url: LOCAL } }] }] },
      vi.fn(async () => {
        throw new Error("missing");
      }),
    );
    expect(sent.messages[0].content[0]).toEqual({ type: "text", text: "[Image unavailable]" });
  });
});
