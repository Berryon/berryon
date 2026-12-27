import sharp from "sharp";
import { afterEach, expect, it, vi } from "vitest";
import { selectInspiration } from "./inspiration";

const thumb = "https://search-image.deepseeksvc.com/image/";
const notes = {
  label: "Studio",
  light: "Backlit",
  composition: "Centered",
  palette: "Blue",
  material: "Glass",
};
afterEach(() => vi.unstubAllGlobals());

it("only fetches trusted thumbnails, excludes failed decodes and duplicates, and binds model indices to original sources", async () => {
  const thumbs = [
    "https://untrusted.example/p",
    `${thumb}a`,
    `${thumb}copy`,
    `${thumb}broken`,
    `${thumb}b`,
  ];
  const results = thumbs.map((_, i) => ({ url: `https://example.org/${i}` }));
  const mock = vi.fn(async (url: string, init: RequestInit) => {
    expect(init.redirect).toBe("error");
    const bytes = url.endsWith("broken")
      ? "invalid"
      : new Uint8Array(
          await sharp({
            create: {
              width: 200,
              height: 160,
              channels: 3,
              background: url.endsWith("b") ? "blue" : "red",
            },
          })
            .png()
            .toBuffer(),
        );
    return new Response(bytes, { headers: { "content-type": "image/png" } });
  });
  vi.stubGlobal("fetch", mock);
  const curate = vi.fn(async (_brief: string, images: Buffer[]) => {
    expect(images).toHaveLength(2);
    return { picks: [2, 2, 8, 1].map((index) => ({ ...notes, index })) };
  });
  const output = await selectInspiration({
    results,
    thumbnails: new Map(results.map((r, i) => [r.url, thumbs[i]])),
    curate,
    queries: ["poster"],
    language: "English",
  });
  expect(mock).toHaveBeenCalledTimes(4);
  expect(output.map((x) => x.source)).toEqual([results[4], results[1]]);
  expect(output[0]?.preview.url).toBe(`${thumb}b`);
});

it("never submits unverified images for vision review", async () => {
  const fetch = vi.fn(),
    curate = vi.fn();
  vi.stubGlobal("fetch", fetch);
  for (const url of [
    `${thumb}../hidden`,
    `${thumb}a?x=y`,
    `${thumb}a#b`,
    "https://search-image.deepseeksvc.com.attacker.test/image/a",
    "http://search-image.deepseeksvc.com/image/a",
  ]) {
    expect(
      await selectInspiration({
        results: [{ url: "a" }],
        thumbnails: new Map([["a", url]]),
        curate,
        queries: [],
        language: "English",
      }),
    ).toEqual([]);
  }
  expect(fetch).not.toHaveBeenCalled();
  expect(curate).not.toHaveBeenCalled();
});
