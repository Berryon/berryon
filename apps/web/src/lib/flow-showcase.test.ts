import assert from "node:assert/strict";
import test from "node:test";
import { createNodeFlowDocument } from "@repo/shared";
import { showcase as enShowcase } from "../locales/en/node-flow-showcase.ts";
import { showcase as zhShowcase } from "../locales/zh-CN/node-flow-showcase.ts";
import {
  buildShowcasePublishInput,
  collectShowcasePublishErrors,
  deriveShowcaseAspectRatio,
  EMPTY_SHOWCASE_COPY_DRAFT,
  formatShowcaseNodeCountLine,
  formatShowcaseRuntime,
  getShowcaseNodeCountParts,
  getShowcasePublishErrorLimit,
  listPublishableImages,
  listPublishableVideos,
  parseShowcaseLearnPoints,
  pickDefaultCoverNode,
  pickDefaultFilmNode,
  runtimeSecondsFromDuration,
  showcaseAspectRatioToCss,
  showcaseAspectRatioValue,
  showcaseCopyName,
  validateShowcaseCopyDraft,
} from "./flow-showcase.ts";
import { createNodeFlowNode } from "./node-flow.ts";

const PROJECT_ID = "00000000-0000-4000-8000-000000000001";

function media(id: string, extra: { width?: number; height?: number; duration?: number } = {}) {
  return { id, url: `https://cdn.example.com/${id}`, ...extra };
}

function documentWithMedia() {
  const document = createNodeFlowDocument();
  document.nodes = [
    createNodeFlowNode("video", { x: 0, y: 0 }, { id: "empty-video" }),
    createNodeFlowNode(
      "video",
      { x: 0, y: 0 },
      {
        id: "shot",
        title: "Shot",
        media: media("shot", { width: 1920, height: 1080, duration: 8 }),
      },
    ),
    createNodeFlowNode(
      "video",
      { x: 0, y: 0 },
      {
        id: "film",
        title: "Final",
        media: media("film", { width: 1920, height: 1080, duration: 121 }),
      },
    ),
    createNodeFlowNode("video", { x: 0, y: 0 }, { id: "unknown", media: media("unknown") }),
    createNodeFlowNode("image", { x: 0, y: 0 }, { id: "empty-image" }),
    createNodeFlowNode(
      "image",
      { x: 0, y: 0 },
      { id: "portrait", media: media("portrait", { width: 1080, height: 1920 }) },
    ),
    createNodeFlowNode(
      "image",
      { x: 0, y: 0 },
      { id: "wide", media: media("wide", { width: 1600, height: 900 }) },
    ),
    createNodeFlowNode("text", { x: 0, y: 0 }, { id: "script", text: "hello" }),
  ];
  return document;
}

test("runtime formats as m:ss and clamps bad input", () => {
  assert.equal(formatShowcaseRuntime(0), "0:00");
  assert.equal(formatShowcaseRuntime(9), "0:09");
  assert.equal(formatShowcaseRuntime(125), "2:05");
  assert.equal(formatShowcaseRuntime(119.6), "2:00");
  assert.equal(formatShowcaseRuntime(3600), "60:00");
  assert.equal(formatShowcaseRuntime(Number.NaN), "0:00");
  assert.equal(formatShowcaseRuntime(-4), "0:00");
});

test("node counts keep display order and drop empty types", () => {
  const counts = { text: 6, image: 28, video: 24, audio: 4, playlist: 0 };
  assert.deepEqual(getShowcaseNodeCountParts(counts), [
    { type: "video", count: 24 },
    { type: "image", count: 28 },
    { type: "text", count: 6 },
    { type: "audio", count: 4 },
  ]);
  assert.equal(
    formatShowcaseNodeCountLine(counts, ({ type, count }) => `${count} ${type}`),
    "24 video · 28 image · 6 text · 4 audio",
  );
  assert.equal(
    formatShowcaseNodeCountLine(
      { text: 0, image: 0, video: 0, audio: 0, playlist: 1 },
      ({ type, count }) => `${count} ${type}`,
    ),
    "1 playlist",
  );
});

test("publishable media only lists nodes that hold a result", () => {
  const document = documentWithMedia();
  assert.deepEqual(
    listPublishableVideos(document).map((node) => node.id),
    ["shot", "film", "unknown"],
  );
  assert.deepEqual(
    listPublishableImages(document).map((node) => node.id),
    ["portrait", "wide"],
  );
});

test("the longest video is the default film; unknown durations never win", () => {
  const videos = listPublishableVideos(documentWithMedia());
  assert.equal(pickDefaultFilmNode(videos)?.id, "film");
  assert.equal(pickDefaultFilmNode([]), null);
  const unknownOnly = videos.filter((node) => node.id === "unknown");
  assert.equal(pickDefaultFilmNode(unknownOnly)?.id, "unknown");
  const tied = [videos[0]!, { ...videos[0]!, id: "later" }];
  assert.equal(pickDefaultFilmNode(tied)?.id, "shot");
});

test("the default cover matches the film's shape and falls back to the first image", () => {
  const images = listPublishableImages(documentWithMedia());
  assert.equal(pickDefaultCoverNode(images, "16:9")?.id, "wide");
  assert.equal(pickDefaultCoverNode(images, "9:16")?.id, "portrait");
  assert.equal(pickDefaultCoverNode(images, "1:1")?.id, "portrait");
  assert.equal(pickDefaultCoverNode(images, null)?.id, "portrait");
  assert.equal(pickDefaultCoverNode([], "16:9"), null);
});

test("aspect ratio snaps measured size to a standard ratio or asks", () => {
  assert.equal(deriveShowcaseAspectRatio(1920, 1080), "16:9");
  assert.equal(deriveShowcaseAspectRatio(1280, 720), "16:9");
  assert.equal(deriveShowcaseAspectRatio(1080, 1920), "9:16");
  assert.equal(deriveShowcaseAspectRatio(1024, 1024), "1:1");
  assert.equal(deriveShowcaseAspectRatio(2560, 1080), "21:9");
  assert.equal(deriveShowcaseAspectRatio(1000, 563), "16:9");
  assert.equal(deriveShowcaseAspectRatio(1000, 800), null);
  assert.equal(deriveShowcaseAspectRatio(undefined, 1080), null);
  assert.equal(deriveShowcaseAspectRatio(0, 0), null);
});

test("stored ratios convert to CSS and numbers, defaulting to 16:9", () => {
  assert.equal(showcaseAspectRatioToCss("9:16"), "9 / 16");
  assert.equal(showcaseAspectRatioToCss("nonsense"), "16 / 9");
  assert.equal(showcaseAspectRatioValue("4:3"), 4 / 3);
  assert.equal(showcaseAspectRatioValue("nonsense"), 16 / 9);
});

test("runtime comes from the film duration, rounded into the contract range", () => {
  assert.equal(runtimeSecondsFromDuration(121.4), 121);
  assert.equal(runtimeSecondsFromDuration(0.2), 1);
  assert.equal(runtimeSecondsFromDuration(99_999), 3600);
  assert.equal(runtimeSecondsFromDuration(undefined), null);
  assert.equal(runtimeSecondsFromDuration(Number.NaN), null);
});

test("learn points are one per non-empty trimmed line", () => {
  assert.deepEqual(parseShowcaseLearnPoints(" a \n\n  \nb\n"), ["a", "b"]);
});

function publishDraft(overrides: Partial<Parameters<typeof buildShowcasePublishInput>[0]> = {}) {
  const document = documentWithMedia();
  const videos = listPublishableVideos(document);
  const images = listPublishableImages(document);
  return {
    projectId: PROJECT_ID,
    en: { title: " Moss ", logline: "A felt fox.", style: "Felt", learnPoints: "One\nTwo" },
    zh: EMPTY_SHOWCASE_COPY_DRAFT,
    filmNode: pickDefaultFilmNode(videos),
    coverNode: images[1] ?? null,
    runtime: "121",
    aspectRatio: "16:9",
    ...overrides,
  };
}

test("publishing builds an admin-only payload with trimmed English copy", () => {
  const result = buildShowcasePublishInput(publishDraft());
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.deepEqual(result.input, {
    projectId: PROJECT_ID,
    copy: {
      en: { title: "Moss", logline: "A felt fox.", style: "Felt", learnPoints: ["One", "Two"] },
    },
    filmUrl: "https://cdn.example.com/film",
    coverUrl: "https://cdn.example.com/wide",
    runtimeSeconds: 121,
    aspectRatio: "16:9",
    visibility: "admin",
  });
});

test("every problem is reported beside its own field, in on-screen order", () => {
  assert.deepEqual(collectShowcasePublishErrors(publishDraft()), []);
  const errors = collectShowcasePublishErrors(
    publishDraft({
      en: { title: "", logline: "x".repeat(241), style: "Felt", learnPoints: "1\n2\n3\n4\n5\n6" },
      zh: { ...EMPTY_SHOWCASE_COPY_DRAFT, title: "苔藓" },
      filmNode: null,
      coverNode: null,
      runtime: "",
    }),
  );
  assert.deepEqual(errors, [
    { field: "en.title", error: "titleRequired" },
    { field: "en.logline", error: "loglineTooLong" },
    { field: "en.learnPoints", error: "tooManyPoints" },
    { field: "zh.logline", error: "loglineRequired" },
    { field: "zh.style", error: "styleRequired" },
    { field: "film", error: "filmRequired" },
    { field: "cover", error: "coverRequired" },
    { field: "runtime", error: "runtimeInvalid" },
  ]);
});

test("the zh-CN block is optional but must be complete once started", () => {
  const partial = buildShowcasePublishInput(
    publishDraft({ zh: { ...EMPTY_SHOWCASE_COPY_DRAFT, title: "苔藓" } }),
  );
  assert.deepEqual(partial, { ok: false, error: "loglineRequired", locale: "zh-CN" });
  const full = buildShowcasePublishInput(
    publishDraft({
      zh: { title: "苔藓", logline: "一只毛毡狐狸。", style: "毛毡", learnPoints: "" },
    }),
  );
  assert.equal(full.ok, true);
  if (full.ok) assert.equal(full.input.copy["zh-CN"]?.title, "苔藓");
});

test("publishing reports the first problem", () => {
  const cases: [Partial<Parameters<typeof buildShowcasePublishInput>[0]>, string][] = [
    [{ en: { ...EMPTY_SHOWCASE_COPY_DRAFT } }, "titleRequired"],
    [{ en: { title: "T", logline: "", style: "S", learnPoints: "" } }, "loglineRequired"],
    [{ en: { title: "T", logline: "L", style: " ", learnPoints: "" } }, "styleRequired"],
    [
      { en: { title: "T", logline: "L", style: "S", learnPoints: "1\n2\n3\n4\n5\n6" } },
      "tooManyPoints",
    ],
    [
      { en: { title: "T", logline: "L", style: "S", learnPoints: "x".repeat(141) } },
      "pointTooLong",
    ],
    [{ filmNode: null }, "filmRequired"],
    [{ coverNode: null }, "coverRequired"],
    [{ runtime: "" }, "runtimeInvalid"],
    [{ runtime: "1.5" }, "runtimeInvalid"],
    [{ runtime: "3601" }, "runtimeInvalid"],
    [{ aspectRatio: "" }, "aspectRatioRequired"],
  ];
  for (const [overrides, error] of cases) {
    const result = buildShowcasePublishInput(publishDraft(overrides));
    assert.equal(result.ok, false, error);
    if (!result.ok) assert.equal(result.error, error);
  }
});

test("copy longer than the server schema allows is rejected, at the limit it passes", () => {
  const ok = { title: "T", logline: "L", style: "S", learnPoints: "" };
  const cases = [
    ["title", 80, "titleTooLong"],
    ["logline", 240, "loglineTooLong"],
    ["style", 60, "styleTooLong"],
  ] as const;
  for (const [key, limit, error] of cases) {
    assert.equal(validateShowcaseCopyDraft({ ...ok, [key]: "x".repeat(limit) }).ok, true, key);
    const result = validateShowcaseCopyDraft({ ...ok, [key]: "x".repeat(limit + 1) });
    assert.equal(result.ok, false, key);
    if (!result.ok) {
      assert.equal(result.error, error);
      assert.equal(getShowcasePublishErrorLimit(result.error), limit);
    }
    // Surrounding whitespace is trimmed before the server counts, so it must not trip the limit.
    assert.equal(validateShowcaseCopyDraft({ ...ok, [key]: ` ${"x".repeat(limit)} ` }).ok, true);
  }
  // Length errors are surfaced through the publish form with the matching message.
  const result = buildShowcasePublishInput(publishDraft({ en: { ...ok, title: "x".repeat(81) } }));
  assert.equal(result.ok, false);
  if (!result.ok) assert.deepEqual([result.error, result.locale], ["titleTooLong", "en"]);
});

test("every publish error has English and Chinese copy", () => {
  for (const error of [
    "titleTooLong",
    "loglineTooLong",
    "styleTooLong",
    "tooManyPoints",
    "pointTooLong",
  ] as const) {
    assert.ok(enShowcase.publish.errors[error], `en ${error}`);
    assert.ok(zhShowcase.publish.errors[error], `zh-CN ${error}`);
  }
  assert.match(enShowcase.publish.errors.titleTooLong, /\{\{count\}\}/);
  assert.match(zhShowcase.publish.errors.styleTooLong, /\{\{count\}\}/);
});

test("template copies are named after the localized title with a copy mark", () => {
  const en = (title: string) => `${title} (copy)`;
  const zh = (title: string) => `${title}（副本）`;
  assert.equal(showcaseCopyName("A Cloud Looking for Work", en), "A Cloud Looking for Work (copy)");
  assert.equal(showcaseCopyName("  找工作的小云 ", zh), "找工作的小云（副本）");
});

test("a long template title is shortened so the copy mark survives the name limit", () => {
  const name = showcaseCopyName("x".repeat(140), (title) => `${title} (copy)`);
  assert.equal(name.length, 100);
  assert.ok(name.endsWith("… (copy)"));
});
