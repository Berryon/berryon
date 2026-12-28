import { afterEach, describe, expect, it, vi } from "vitest";
import { resolveMediaKeys, storeMediaKeys } from "./media-storage-normalize";

afterEach(() => vi.unstubAllEnvs());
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

it("round-trips nested Flow run inputs and timeline tracks across RustFS origins", () => {
  vi.stubEnv("S3_PUBLIC_URL", "http://localhost:8080/media");
  vi.stubEnv("S3_FORCE_PATH_STYLE", "true");
  vi.stubEnv("S3_BUCKET_NAME", "rustfs");
  const document = (prefix: string) => {
    const url = `${prefix}assets/demo.png`;
    return {
      runs: [
        {
          request: {
            input: {
              startImage: url,
              endImage: url,
              referenceVideos: [url],
              referenceAudios: [url],
              imageData: url,
              maskData: url,
            },
          },
          results: [{ url }],
          textInputs: [{ text: "assets/demo.png" }],
        },
      ],
      timeline: { shots: [{ voiceoverUrl: url }], audio: { musicUrl: url } },
    };
  };
  const stored = storeMediaKeys(document("http://localhost:8080/media/rustfs/"));
  expect(stored).toEqual(document(""));
  vi.stubEnv("S3_PUBLIC_URL", "https://cdn.example");
  expect(resolveMediaKeys(stored)).toEqual(document("https://cdn.example/rustfs/"));
});

it("updates old loopback media in desktop snapshots only in self-host mode", () => {
  vi.stubEnv("DESKTOP_MODE", "true");
  vi.stubEnv("S3_PUBLIC_URL", "http://127.0.0.1:45001/media");
  const old = "http://127.0.0.1:43117/media/projects/p/input.png";
  const request = { imageData: old, referenceImages: [old], prompt: old };
  vi.stubEnv("SELF_HOST_MODE", "false");
  expect(resolveMediaKeys(request)).toEqual(request);
  vi.stubEnv("SELF_HOST_MODE", "true");
  const current = old.replace("43117", "45001");
  expect(resolveMediaKeys(request)).toEqual({
    imageData: current,
    referenceImages: [current],
    prompt: old,
  });
});
