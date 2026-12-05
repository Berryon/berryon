import assert from "node:assert/strict";
import test, { after, afterEach, beforeEach } from "node:test";
import { installDomTestGlobals } from "@/lib/dom-test-setup";

const dom = installDomTestGlobals();
const React = await import("react");
const { cleanup, fireEvent, render } = await import("@testing-library/react");
const { MediaThumbnail } = await import("./media-thumbnail");

beforeEach(() => cleanup());
afterEach(() => cleanup());
after(() => dom.restore());

function renderThumbnail(props: Record<string, unknown>) {
  return render(React.createElement(MediaThumbnail, props as never));
}

test("images render through the CDN image transform", () => {
  const { container } = renderThumbnail({
    src: "https://img.berryon.ai/projects/p/images/a.png",
    mediaType: "image",
    imagePreset: "thumb",
  });
  const img = container.querySelector("img");
  assert.ok(img);
  assert.match(img.getAttribute("src") ?? "", /\/cdn-cgi\/image\//);
  assert.match(img.getAttribute("src") ?? "", /projects\/p\/images\/a\.png$/);
});

test("videos start with a Cloudflare poster and fall back to the first video frame", () => {
  const { container } = renderThumbnail({
    src: "https://img.berryon.ai/projects/p/videos/v.mp4",
    mediaType: "video",
    imagePreset: "thumb",
    videoPreset: "thumb",
  });
  const poster = container.querySelector("img");
  assert.ok(poster);
  assert.match(poster.getAttribute("src") ?? "", /\/cdn-cgi\/media\//);

  fireEvent.error(poster);
  const video = container.querySelector("video");
  assert.ok(video);
  assert.match(video.getAttribute("src") ?? "", /#t=0\.1$/);
  assert.equal(video.getAttribute("preload"), "metadata");
  assert.equal(video.hasAttribute("muted"), true);
});

test("extensionless Workflow results render a video frame directly", () => {
  const { container } = renderThumbnail({
    src: "https://media.berryon.ai/generation-results/task/attempt/0",
    mediaType: "video",
    imagePreset: "thumb",
    videoPreset: "thumb",
  });
  assert.equal(container.querySelector("img"), null);
  const video = container.querySelector("video");
  assert.ok(video);
  assert.equal(
    video.getAttribute("src"),
    "https://media.berryon.ai/generation-results/task/attempt/0#t=0.1",
  );
});

test("a persisted cover wins over the runtime poster", () => {
  const { container } = renderThumbnail({
    src: "https://media.berryon.ai/generation-results/task/attempt/0",
    mediaType: "video",
    coverSrc: "https://media.berryon.ai/generation-results/task/attempt/0_cover.webp",
    imagePreset: "thumb",
    videoPreset: "thumb",
  });
  const img = container.querySelector("img");
  assert.ok(img);
  assert.match(img.getAttribute("src") ?? "", /0_cover\.webp$/);
  assert.match(img.getAttribute("src") ?? "", /\/cdn-cgi\/image\//);
});

test("images from other hosts keep the original URL", () => {
  const { container } = renderThumbnail({
    src: "https://example.com/a.png",
    mediaType: "image",
    imagePreset: "thumb",
  });
  assert.equal(container.querySelector("img")?.getAttribute("src"), "https://example.com/a.png");
});

test("failed media renders a type icon instead of a broken image", () => {
  const { container } = renderThumbnail({
    src: "https://img.berryon.ai/projects/p/images/missing.png",
    mediaType: "image",
    imagePreset: "thumb",
  });
  const img = container.querySelector("img");
  assert.ok(img);
  fireEvent.error(img);
  assert.equal(container.querySelector("img"), null);
  assert.equal(
    container
      .querySelector("[data-media-thumbnail-fallback]")
      ?.getAttribute("data-media-thumbnail-fallback"),
    "image",
  );
});
