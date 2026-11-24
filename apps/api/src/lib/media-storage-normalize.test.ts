import { describe, expect, it } from "vitest";
import { resolveMediaKeys, storeMediaKeys } from "./media-storage-normalize";

process.env.R2_CDN_DOMAIN = "img.berryon.ai";

describe("media document normalization", () => {
  it("stores keys in canvas asset and Flow media fields", () => {
    const document = {
      document: {
        store: {
          "asset:1": {
            props: { src: "https://media.berryon.ai/projects/p/images/a.png" },
          },
        },
      },
      nodes: [{ media: { url: "https://img.berryon.ai/projects/p/videos/v.mp4" } }],
      references: [{ media: { url: "https://media.berryon.ai/generation-results/t/a/0" } }],
    };
    expect(storeMediaKeys(document)).toEqual({
      document: {
        store: {
          "asset:1": { props: { src: "projects/p/images/a.png" } },
        },
      },
      nodes: [{ media: { url: "projects/p/videos/v.mp4" } }],
      references: [{ media: { url: "generation-results/t/a/0" } }],
    });
  });

  it("resolves keys back to absolute URLs on read", () => {
    const document = {
      document: {
        store: {
          "asset:1": { props: { src: "projects/p/images/a.png" } },
        },
      },
      nodes: [{ media: { url: "generation-results/t/a/0" } }],
    };
    expect(resolveMediaKeys(document)).toEqual({
      document: {
        store: {
          "asset:1": { props: { src: "https://img.berryon.ai/projects/p/images/a.png" } },
        },
      },
      nodes: [{ media: { url: "https://img.berryon.ai/generation-results/t/a/0" } }],
    });
  });

  it("leaves foreign URLs, prompts and blob URLs untouched", () => {
    const document = {
      prompt: "https://media.berryon.ai/projects/p/images/a.png",
      nodes: [{ media: { url: "blob:https://berryon.ai/abc" } }],
      other: { src: "https://example.com/a.png" },
    };
    expect(storeMediaKeys(document)).toEqual(document);
    expect(resolveMediaKeys(document)).toEqual(document);
  });

  it("leaves unrecognized paths on media hosts as URLs", () => {
    const document = { nodes: [{ media: { url: "https://img.berryon.ai/misc/a.png" } }] };
    expect(storeMediaKeys(document)).toEqual(document);
    expect(resolveMediaKeys(document)).toEqual(document);
  });

  it("handles array-of-string media fields", () => {
    const document = {
      referenceImages: ["https://img.berryon.ai/projects/p/a.png", "https://example.com/b.png"],
    };
    expect(storeMediaKeys(document)).toEqual({
      referenceImages: ["projects/p/a.png", "https://example.com/b.png"],
    });
    expect(resolveMediaKeys(storeMediaKeys(document))).toEqual(document);
  });
});
