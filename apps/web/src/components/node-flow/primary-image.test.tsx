import assert from "node:assert/strict";
import test, { after, afterEach, beforeEach } from "node:test";
import { buildCdnImageUrl } from "@/lib/cdn-transform";
import { installDomTestGlobals } from "@/lib/dom-test-setup";
import { getNodeFlowImageDisplayPreset } from "@/lib/node-flow-image-display";

const dom = installDomTestGlobals();
const React = await import("react");
const { cleanup, fireEvent, render, screen, waitFor } = await import("@testing-library/react");
const { I18nextProvider } = await import("react-i18next");
const i18next = await import("i18next");
const { nodeFlow: nodeFlowEn } = await import("@/locales/en/node-flow");
const { NodeFlowPrimaryImage } = await import("./primary-image");

const i18n = i18next.createInstance();
await i18n.init({
  lng: "en",
  fallbackLng: "en",
  defaultNS: "nodeFlow",
  resources: { en: { nodeFlow: nodeFlowEn } },
});

const media = { id: "media-1", url: "https://img.berryon.art/primary.png" };
const loads: { media: { id: string }; dimensions: { width: number; height: number } }[] = [];

function renderImage(overrides: Record<string, unknown> = {}) {
  return render(
    React.createElement(
      I18nextProvider,
      { i18n },
      React.createElement(NodeFlowPrimaryImage, {
        media,
        alt: "Primary image",
        zoom: 1,
        onImageLoad: (identity: { id: string }, dimensions: { width: number; height: number }) =>
          loads.push({ media: identity, dimensions }),
        ...overrides,
      } as never),
    ),
  );
}

function firstImage(): HTMLImageElement {
  const image = window.document.querySelector(".nf-primary-image");
  assert.ok(image instanceof window.HTMLImageElement);
  return image;
}

beforeEach(() => {
  loads.length = 0;
  cleanup();
});
afterEach(() => cleanup());
after(() => dom.restore());

test("primary image renders the CDN-transformed source with the alt text", () => {
  renderImage();
  const image = firstImage();
  const expected = buildCdnImageUrl(media.url, {
    preset: getNodeFlowImageDisplayPreset(1),
  });
  const src = image.getAttribute("src") ?? "";
  assert.equal(src, expected);
  // Independent of the helper output: the CDN transform URL must carry the resize/quality options.
  assert.match(src, /\/cdn-cgi\/image\//);
  assert.match(src, /format=auto/);
  assert.match(src, /quality=\d+/);
  assert.equal(image.getAttribute("alt"), "Primary image");
  assert.equal(image.getAttribute("draggable"), "false");
});

test("loading reports the media identity and natural dimensions", async () => {
  renderImage();
  const image = firstImage();
  Object.defineProperty(image, "naturalWidth", { configurable: true, value: 640 });
  Object.defineProperty(image, "naturalHeight", { configurable: true, value: 480 });
  fireEvent.load(image);
  // The state machine reports the load after its decode frame settles.
  await waitFor(() => assert.equal(loads.length, 1));
  assert.deepEqual(loads, [
    {
      media: { id: "media-1", url: media.url },
      dimensions: { width: 640, height: 480 },
    },
  ]);
});

test("load failure shows the localized retry alert and remounts the same URL", async () => {
  renderImage();
  const failed = firstImage();
  fireEvent.error(failed);
  const alert = await waitFor(() => screen.getByRole("alert"));
  assert.match(alert.textContent ?? "", /couldn't be loaded|could not be loaded|failed/i);
  const retry = screen.getByRole("button", { name: /retry/i });
  fireEvent.click(retry);
  const next = firstImage();
  assert.notEqual(next, failed, "retry should remount a fresh image element");
  assert.equal(
    next.getAttribute("src"),
    buildCdnImageUrl(media.url, {
      preset: getNodeFlowImageDisplayPreset(1),
    }),
  );
});

test("zoom changes request a different display preset", async () => {
  const { rerender } = renderImage();
  const before = firstImage().getAttribute("src");
  rerender(
    React.createElement(
      I18nextProvider,
      { i18n },
      React.createElement(NodeFlowPrimaryImage, {
        media,
        alt: "Primary image",
        zoom: 4,
        onImageLoad: () => {},
      }),
    ),
  );
  const expected = buildCdnImageUrl(media.url, {
    preset: getNodeFlowImageDisplayPreset(4),
  });
  await waitFor(() => {
    const sources = [...window.document.querySelectorAll(".nf-primary-image")].map((node) =>
      node.getAttribute("src"),
    );
    assert.ok(sources.includes(expected), sources.join(", "));
  });
  assert.notEqual(before, expected);
});
