import { afterEach, describe, expect, it, vi } from "vitest";
import type { ProviderOutput } from "../../workflow/contracts";
import {
  classifyOutputModeration,
  createOutputModerationPort,
  OUTPUT_BLOCKED_ERROR_CODE,
  SkippedOutputModeration,
  selectModerationInputs,
} from "./output-moderation";

function output(mediaType: "image" | "video", index: number): ProviderOutput {
  return {
    index,
    mediaType,
    sourceUrl: `https://provider.test/${mediaType}-${index}`,
  } as ProviderOutput;
}

function payload(categories: Record<string, boolean>) {
  return { results: [{ flagged: true, categories }] };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("output moderation adapter", () => {
  it("blocks on the generic sexual category", () => {
    expect(classifyOutputModeration(payload({ sexual: true }))).toEqual({
      kind: "blocked",
      verdict: "sexual",
    });
  });

  it("clears non-sexual flags, because the gate only owns sexual output", () => {
    expect(classifyOutputModeration(payload({ violence: true, illicit: true }))).toEqual({
      kind: "clear",
    });
    expect(classifyOutputModeration({ results: [] })).toEqual({ kind: "clear" });
  });

  it("only sends images, since the endpoint rejects video", () => {
    const inputs = selectModerationInputs([output("image", 0), output("video", 1)]);
    expect(inputs.map((input) => input.index)).toEqual([0]);
  });

  it("skips the request entirely when there is nothing to check", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const port = createOutputModerationPort({ APIMART_API_KEY: "key" });
    await expect(port.review({ outputs: [output("video", 0)] })).resolves.toEqual({
      kind: "clear",
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("checks each bitmap in mixed Bria outputs and preserves blocked/outage verdicts", async () => {
    const rendered: ProviderOutput = {
      index: 2,
      mediaType: "image",
      layerRender: {
        width: 100,
        height: 100,
        content: {
          kind: "vector",
          color: "#ffffff",
          borderRadius: 0,
          borderWidth: 0,
          borderColor: "#00000000",
        },
      },
    };
    const outputs = [output("image", 0), output("image", 1), rendered, output("video", 3)];
    let blocked = true;
    const fetchMock = vi.fn(async (_url: string, init: RequestInit) => {
      const body = JSON.parse(init.body as string);
      expect(body.input).toHaveLength(1);
      const url = body.input[0].image_url.url;
      expect(url).toMatch(/^https:\/\/provider.test\/image-[01]$/);
      return url.endsWith("0")
        ? new Response("outage", { status: 503 })
        : new Response(JSON.stringify(payload({ sexual: blocked })));
    });
    vi.stubGlobal("fetch", fetchMock);
    const port = createOutputModerationPort({ APIMART_API_KEY: "key" });
    await expect(port.review({ outputs })).resolves.toEqual({ kind: "blocked", verdict: "sexual" });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    blocked = false;
    await expect(port.review({ outputs })).resolves.toEqual({
      kind: "unavailable",
      reason: "http_503",
    });
    expect(fetchMock).toHaveBeenCalledTimes(4);
    await expect(port.review({ outputs: [rendered] })).resolves.toEqual({ kind: "clear" });
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });

  it("blocks when the provider flags the image", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify(payload({ sexual: true })))),
    );
    const port = createOutputModerationPort({ APIMART_API_KEY: "key" });
    await expect(port.review({ outputs: [output("image", 0)] })).resolves.toEqual({
      kind: "blocked",
      verdict: "sexual",
    });
  });

  it("reports unavailable on an error status or a transport failure", async () => {
    const port = createOutputModerationPort({ APIMART_API_KEY: "key" });
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("boom", { status: 500 })),
    );
    await expect(port.review({ outputs: [output("image", 0)] })).resolves.toEqual({
      kind: "unavailable",
      reason: "http_500",
    });
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new Error("socket closed");
      }),
    );
    const failure = await port.review({ outputs: [output("image", 0)] });
    expect(failure.kind).toBe("unavailable");
  });

  it("falls back to a skipped port without an API key", async () => {
    const port = createOutputModerationPort({});
    expect(port).toBeInstanceOf(SkippedOutputModeration);
    await expect(port.review({ outputs: [output("image", 0)] })).resolves.toEqual({
      kind: "unavailable",
      reason: "not_configured",
    });
  });

  it("names the error code the settlement records", () => {
    expect(OUTPUT_BLOCKED_ERROR_CODE).toBe("GENERATION_OUTPUT_BLOCKED");
  });
});
