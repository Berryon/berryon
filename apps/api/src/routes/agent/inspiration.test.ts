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

function stubGreys(levels: number[]) {
  const results = levels.map((_, i) => ({ url: `https://example.org/${i}` }));
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      const level = levels[Number(url.slice(thumb.length))];
      const bytes = await sharp({
        create: {
          width: 160,
          height: 160,
          channels: 3,
          background: { r: level, g: level, b: level },
        },
      })
        .png()
        .toBuffer();
      return new Response(new Uint8Array(bytes), { headers: { "content-type": "image/png" } });
    }),
  );
  return { results, thumbnails: new Map(results.map((r, i) => [r.url, `${thumb}${i}`])) };
}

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
    return { picks: [2, 2, 8, 1].map((index) => ({ ...notes, index, direction: index })) };
  });
  const output = await selectInspiration({
    goal: "variety",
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
        goal: "variety",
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

it("shows one image per direction when the user wants variety", async () => {
  const { results, thumbnails } = stubGreys([0, 60, 120, 180]);
  const curate = vi.fn(async (brief: string) => {
    expect(JSON.parse(brief)).toEqual({
      language: "Chinese",
      goal: "variety",
      queries: ["perfume ad"],
    });
    return {
      picks: [1, 2, 3, 4].map((index) => ({ ...notes, index, direction: index === 4 ? 2 : 1 })),
    };
  });
  const output = await selectInspiration({
    goal: "variety",
    results,
    thumbnails,
    curate,
    queries: ["perfume ad"],
    language: "Chinese",
  });
  expect(output.map((item) => item.source)).toEqual([results[0], results[3]]);
});

it("keeps images that share a direction when the user wants more of one look", async () => {
  const { results, thumbnails } = stubGreys([0, 60, 120]);
  const picks = [3, 1, 2].map((index) => ({ ...notes, index, direction: 1 }));
  const base = { results, thumbnails, queries: ["perfume ad"], language: "English" };
  const expected = [results[2], results[0], results[1]];
  const fromSearch = await selectInspiration({
    ...base,
    goal: "match",
    curate: async () => ({ picks }),
  });
  expect(fromSearch.map((item) => item.source)).toEqual(expected);
});

it("drops malformed picks without losing the valid ones and shows at most four", async () => {
  const { results, thumbnails } = stubGreys([0, 40, 80, 120, 160, 200]);
  const output = await selectInspiration({
    goal: "variety",
    results,
    thumbnails,
    queries: ["poster"],
    language: "English",
    curate: async () => ({
      picks: [
        { ...notes, index: 1, direction: 1, label: "x".repeat(49) },
        { ...notes, index: 2 },
        ...[3, 4, 5, 6, 1].map((index) => ({ ...notes, index, direction: index })),
      ],
    }),
  });
  expect(output.map((item) => item.source)).toEqual([2, 3, 4, 5].map((i) => results[i]));
});

it("fills the ten review slots with distinct images from a larger pool", async () => {
  const { results, thumbnails } = stubGreys([
    ...Array(8).fill(0),
    ...Array.from({ length: 12 }, (_, i) => 20 + i * 18),
  ]);
  const curate = vi.fn(async (_brief: string, images: Buffer[]) => {
    expect(images).toHaveLength(10);
    return { picks: [{ ...notes, index: 10, direction: 1 }] };
  });
  const output = await selectInspiration({
    goal: "variety",
    results,
    thumbnails,
    curate,
    queries: ["poster"],
    language: "English",
  });
  expect(curate).toHaveBeenCalledOnce();
  expect(output[0]?.source).toBe(results[16]);
});
