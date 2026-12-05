import assert from "node:assert/strict";
import test from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { DreamcoreVideoExamples } from "@/components/public/dreamcore-video-examples";
import { MarketingVideoPreviewPanel } from "../../../marketing/components/marketing/MarketingVideoPreviewPanel";
import { aiAvatarVideoExamples } from "../../../marketing/data/ai-avatar-video-assets";
import { aiChristmasVideoExamples } from "../../../marketing/data/ai-christmas-video-assets";
import {
  aiLoveStoryVideoAssets,
  aiLoveStoryVideoExamples,
} from "../../../marketing/data/ai-love-story-video-assets";
import { angryDanceFilterExamples } from "../../../marketing/data/angry-dance-filter-assets";
import {
  createDreamcoreVideoJsonLd,
  dreamcoreVideoExamples,
} from "../../../marketing/data/dreamcore-examples";
import { hotelLobbyAiExamples } from "../../../marketing/data/hotel-lobby-ai-assets";
import { marketingAssetUrl } from "../../../marketing/lib/marketing-assets";
import AiAvatarVideoPage from "./ai-avatar-video";
import AiChristmasVideoPage from "./ai-christmas-video";
import AiLoveStoryVideoPage from "./ai-love-story-video";
import AngryDanceFilterPage from "./angry-dance-filter";
import HotelLobbyAiPage from "./hotel-lobby-ai";

const pages = [
  ["/ai-avatar-video", AiAvatarVideoPage, aiAvatarVideoExamples],
  ["/ai-christmas-video", AiChristmasVideoPage, aiChristmasVideoExamples],
  ["/ai-love-story-video", AiLoveStoryVideoPage, aiLoveStoryVideoExamples],
  ["/angry-dance-filter", AngryDanceFilterPage, angryDanceFilterExamples],
  ["/hotel-lobby-ai", HotelLobbyAiPage, hotelLobbyAiExamples],
] as const;

for (const [path, Page, examples] of pages) {
  test(`${path} renders poster-first gallery videos with native controls and stable sizes`, () => {
    const html = renderToStaticMarkup(
      <MemoryRouter initialEntries={[path]}>
        <Page />
      </MemoryRouter>,
    );
    const videos = html.match(/<video\b[^>]*>/g) ?? [];
    const gallery = videos.filter((tag) => tag.includes('loading="lazy"'));
    assert.equal(gallery.length, 2);
    for (const example of examples) {
      const video = gallery.find((tag) => tag.includes(`src="${marketingAssetUrl(example.src)}"`));
      assert.ok(video, example.src);
      assert.ok(video.includes(`poster="${marketingAssetUrl(example.poster)}"`));
      assert.ok(video.includes(`width="${example.width}"`));
      assert.ok(video.includes(`height="${example.height}"`));
      assert.match(video, /\bcontrols=""[^>]*\bpreload="none"/);
    }
    for (const video of videos) {
      assert.doesNotMatch(video, /\b(?:autoplay|loop)=/i);
    }

    if (path === "/ai-love-story-video") {
      const { poster, src } = aiLoveStoryVideoAssets.couple;
      const initial = videos.filter((tag) => !tag.includes('loading="lazy"'));
      assert.equal(initial.length, 2);
      for (const video of initial) {
        assert.ok(video.includes(`src="${marketingAssetUrl(src)}"`));
        assert.ok(video.includes(`poster="${marketingAssetUrl(poster)}"`));
        assert.match(video, /\bcontrols=""[^>]*\bpreload="none"/);
      }
    }
  });
}

test("the video workbench keeps native playback and download for a generated result", () => {
  const resultUrl = "https://cdn.example.com/result.mp4";
  const html = renderToStaticMarkup(
    <MarketingVideoPreviewPanel
      active={false}
      activePreview={{ alt: "Example", poster: "/poster.webp", src: "/example.mp4" }}
      busyLabel="Generating"
      configName="Seedance 2.0"
      downloadLabel="Download"
      emptyLabel="Your video will appear here"
      resolution="480p"
      resultUrl={resultUrl}
      submitting={false}
    />,
  );
  assert.match(html, /<video\b[^>]*\bcontrols=""[^>]*\bpreload="metadata"/);
  assert.ok(html.includes(`src="${resultUrl}"`));
  assert.ok(html.includes(`href="${resultUrl}"`));
  assert.doesNotMatch(html, /\bposter="/);
});

test("dreamcore video examples render poster-first, lazy, silent native players", () => {
  const html = renderToStaticMarkup(
    <MemoryRouter initialEntries={["/ai-dreamcore-generator"]}>
      <DreamcoreVideoExamples locale="en" />
    </MemoryRouter>,
  );
  const videos = html.match(/<video\b[^>]*>/g) ?? [];
  assert.equal(videos.length, dreamcoreVideoExamples.length);
  for (const example of dreamcoreVideoExamples) {
    const video = videos.find((tag) => tag.includes(`src="${marketingAssetUrl(example.src)}"`));
    assert.ok(video, example.src);
    assert.match(marketingAssetUrl(example.src), /^https:\/\/img\.berryon\.ai\//);
    assert.ok(video.includes(`poster="${marketingAssetUrl(example.poster)}"`));
    assert.match(video, /\bcontrols=""[^>]*\bpreload="none"/);
    assert.doesNotMatch(video, /\b(?:autoplay|loop)=/i);
  }
  assert.ok(html.includes('href="/ai-video-generator"'));
  for (const [locale, expectedHref] of [
    ["ja", "/ai-video-generator"],
    ["ko", "/ai-video-generator"],
    ["zh-CN", "/zh-CN/ai-video-generator"],
  ] as const) {
    const localizedHtml = renderToStaticMarkup(
      <MemoryRouter initialEntries={[`/${locale}/ai-dreamcore-generator`]}>
        <DreamcoreVideoExamples locale={locale} />
      </MemoryRouter>,
    );
    assert.ok(
      localizedHtml.includes(`href="${expectedHref}"`),
      `expected ${locale} dreamcore video link to resolve to ${expectedHref}`,
    );
  }
  const videoSchema = createDreamcoreVideoJsonLd("ja", marketingAssetUrl);
  assert.equal(videoSchema.length, dreamcoreVideoExamples.length);
  for (const item of videoSchema) {
    assert.equal(item["@type"], "VideoObject");
    assert.match(item.contentUrl, /^https:\/\/img\.berryon\.ai\/.*\.mp4$/);
    assert.match(item.thumbnailUrl, /^https:\/\/img\.berryon\.ai\/.*\.webp$/);
  }
});
