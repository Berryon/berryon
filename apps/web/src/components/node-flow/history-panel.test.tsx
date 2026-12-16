import assert from "node:assert/strict";
import test, { after, afterEach, beforeEach } from "node:test";
import type { GenerationTaskResult, GenerationTaskSummary } from "@repo/shared";
import { installDomTestGlobals } from "@/lib/dom-test-setup";

const dom = installDomTestGlobals();
const React = await import("react");
const { cleanup, fireEvent, render, waitFor } = await import("@testing-library/react");
const { QueryClient, QueryClientProvider } = await import("@tanstack/react-query");
const { I18nextProvider } = await import("react-i18next");
const i18next = await import("i18next");
const { nodeFlow: nodeFlowEn } = await import("@/locales/en/node-flow");
const { nodeFlow: nodeFlowZh } = await import("@/locales/zh-CN/node-flow");
const { canvas: canvasEn } = await import("@/locales/en/canvas");
const { NodeFlowHistoryPanel, historyViewerChunk } = await import("./history-panel");
const { setTestSessionUser } = await import("@/hooks/flow-history-test-session");
const { NodeFlowUIProvider } = await import("./context");

const originalFetch = globalThis.fetch;
const PROJECT = "11111111-1111-4111-8111-111111111111";
const COVER = "https://cdn.berryon.ai/generation-results/a/0_cover.webp";
const VIDEO_WITH_COVER = "https://cdn.berryon.ai/generation-results/a/0";
const VIDEO_NO_COVER = "https://media.example.test/legacy/clip.mp4";
const IMAGE = "https://cdn.berryon.ai/generation-results/b/0.png";

let pages: { tasks: unknown[]; nextCursor: string | null }[] = [];
let failFrom = Number.POSITIVE_INFINITY;
let calls = 0;

function result(mediaId: string, url: string, mediaType: "image" | "video", coverUrl?: string) {
  return { mediaId, url, mediaType, ...(coverUrl ? { coverUrl } : {}) } as GenerationTaskResult;
}
function task(id: string, type: GenerationTaskSummary["type"], results: GenerationTaskResult[]) {
  return {
    id,
    type,
    projectId: PROJECT,
    status: "succeeded",
    createdAt: new Date().toISOString(),
    requestPayload: {
      prompt: `prompt ${id}`,
      ...(type === "image_generate" ? {} : { duration: 5 }),
    },
    reservationStatus: "consumed",
    reservedMicroUsd: 120000,
    chargedMicroUsd: 90000,
    results,
  } as unknown as GenerationTaskSummary;
}
const G1 = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const G2 = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const G3 = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const fixtureTasks = () => [
  task("t-cover", "video_generate", [result(G1, VIDEO_WITH_COVER, "video", COVER)]),
  task("t-legacy", "video_generate", [result(G2, VIDEO_NO_COVER, "video")]),
  task("t-image", "image_generate", [result(G3, IMAGE, "image")]),
];

const realViewerLoad = historyViewerChunk.load;
beforeEach(() => {
  setTestSessionUser("user-a");
  historyViewerChunk.load = realViewerLoad;
  calls = 0;
  failFrom = Number.POSITIVE_INFINITY;
  pages = [{ tasks: fixtureTasks(), nextCursor: null }];
  globalThis.fetch = (async () => {
    const index = calls++;
    if (index >= failFrom)
      return Response.json(
        { success: false, error: { code: "INTERNAL", message: "boom" } },
        { status: 500 },
      );
    return Response.json({ success: true, data: pages[Math.min(index, pages.length - 1)] });
  }) as typeof fetch;
});
afterEach(() => {
  cleanup();
  setTestSessionUser(null);
  globalThis.fetch = originalFetch;
});
after(() => dom.restore());

async function makeI18n(lng: "en" | "zh-CN" = "en") {
  const i18n = i18next.createInstance();
  await i18n.init({
    lng,
    fallbackLng: "en",
    defaultNS: "nodeFlow",
    resources: {
      en: { nodeFlow: nodeFlowEn, canvas: canvasEn },
      "zh-CN": { nodeFlow: nodeFlowZh, canvas: canvasEn },
    },
  });
  return i18n;
}

async function mount(
  overrides: Partial<React.ComponentProps<typeof NodeFlowHistoryPanel>> = {},
  lng: "en" | "zh-CN" = "en",
) {
  const i18n = await makeI18n(lng);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const props = {
    projectId: PROJECT,
    open: true,
    disabled: false,
    onClose: () => {},
    onInsert: () => "inserted" as const,
    ...overrides,
  };
  const view = render(
    React.createElement(
      QueryClientProvider,
      { client },
      React.createElement(
        I18nextProvider,
        { i18n },
        React.createElement(NodeFlowHistoryPanel, props),
      ),
    ),
  );
  return { view, client, props };
}

test("a video with a cover renders it, with a play glyph and the duration", async () => {
  const { view } = await mount();
  const thumb = await view.findByRole("button", { name: /View details: prompt t-cover/ });
  await waitFor(() => assert.ok(thumb.querySelector("img")));
  assert.match(thumb.querySelector("img")?.getAttribute("src") ?? "", /0_cover\.webp/);
  assert.equal(thumb.querySelector("video"), null, "no bare <video> when a cover exists");
  assert.ok(thumb.querySelector(".nf-history-play"));
  assert.equal(thumb.querySelector(".nf-history-duration")?.textContent, "0:05");
  // The actual charged amount is still what history shows.
  assert.ok(view.getAllByText(/Charged \$0\.09/).length > 0);
});

test("a legacy video without a cover falls back, and then to an icon if frames fail", async () => {
  const { view } = await mount();
  const thumb = await view.findByRole("button", { name: /View details: prompt t-legacy/ });
  const video = thumb.querySelector("video");
  assert.ok(video, "first-frame fallback is used when there is no cover");
  assert.ok(thumb.querySelector(".nf-history-play"), "still reads as a video");
  fireEvent.error(video as HTMLVideoElement);
  await waitFor(() => assert.ok(thumb.querySelector('[data-media-thumbnail-fallback="video"]')));
});

test("clicking a result opens the in-app viewer instead of a new tab", async () => {
  const inserted: string[] = [];
  const { view } = await mount({
    onInsert: (_task, item) => {
      inserted.push(item.mediaId);
      return "inserted";
    },
  });
  assert.equal(view.container.querySelector('a[target="_blank"]'), null);
  const thumb = await view.findByRole("button", { name: /View details: prompt t-cover/ });
  thumb.focus();
  fireEvent.click(thumb);

  const dialog = await view.findByRole("dialog");
  assert.ok(dialog.querySelector("video"), "the video plays inside the app");
  assert.ok(view.getByRole("button", { name: "Download" }));
  const original = view.getByRole("link", { name: /Open original/ });
  assert.equal(original.getAttribute("href"), VIDEO_WITH_COVER);

  fireEvent.click(view.getByRole("button", { name: "Add to canvas" }));
  assert.deepEqual(inserted, [G1]);

  fireEvent.keyDown(dialog, { key: "Escape" });
  await waitFor(() => assert.equal(view.queryByRole("dialog"), null));
  assert.equal(document.activeElement, thumb, "focus returns to the item that opened it");
});

test("an image opens a zoomable viewer", async () => {
  const { view } = await mount();
  const thumb = await view.findByRole("button", { name: /View details: prompt t-image/ });
  fireEvent.click(thumb);
  const dialog = await view.findByRole("dialog");
  assert.ok(view.getByRole("button", { name: "Zoom in" }));
  assert.ok(view.getByRole("button", { name: "Zoom out" }));
  assert.equal(dialog.querySelector("video"), null);
});

test("loading, empty and error states are shown and translated", async () => {
  pages = [{ tasks: [], nextCursor: null }];
  const empty = await mount();
  assert.ok(await empty.view.findByText("No generation history in this canvas yet."));
  empty.view.unmount();

  calls = 0;
  failFrom = 0;
  const failing = await mount();
  assert.ok(await failing.view.findByText("Could not load history."));
  assert.ok(failing.view.getByRole("button", { name: "Retry" }));
  failing.view.unmount();

  calls = 0;
  failFrom = Number.POSITIVE_INFINITY;
  pages = [{ tasks: fixtureTasks(), nextCursor: null }];
  const zh = await mount({}, "zh-CN");
  assert.ok(await zh.view.findByRole("button", { name: /查看详情: prompt t-cover/ }));
});

test("a failed next page shows its own retry and keeps the list", async () => {
  pages = [{ tasks: fixtureTasks(), nextCursor: "c1" }];
  const { view } = await mount();
  await view.findByRole("button", { name: /View details: prompt t-cover/ });
  failFrom = 1;
  fireEvent.click(view.getByRole("button", { name: "Load more" }));
  assert.ok(await view.findByText("Could not load more."));
  assert.ok(view.getByRole("button", { name: "Retry" }));
  assert.ok(view.getByRole("button", { name: /View details: prompt t-cover/ }));
});

test("reopening shows the cached list immediately, without another request", async () => {
  const i18n = await makeI18n();
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const tree = (open: boolean) =>
    React.createElement(
      QueryClientProvider,
      { client },
      React.createElement(
        I18nextProvider,
        { i18n },
        React.createElement(NodeFlowHistoryPanel, {
          projectId: PROJECT,
          open,
          disabled: false,
          onClose: () => {},
          onInsert: () => "inserted" as const,
        }),
      ),
    );
  const view = render(tree(true));
  await view.findByRole("button", { name: /View details: prompt t-cover/ });
  view.rerender(tree(false));
  view.rerender(tree(true));
  assert.ok(view.getByRole("button", { name: /View details: prompt t-cover/ }));
  assert.equal(view.queryByText("Loading…"), null);
  await new Promise((resolve) => setTimeout(resolve, 30));
  assert.equal(calls, 1);
});

test("the added state follows the canvas: deleting the node makes the result available again", async () => {
  const i18n = await makeI18n();
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const tree = (nodes: unknown[]) =>
    React.createElement(
      QueryClientProvider,
      { client },
      React.createElement(
        I18nextProvider,
        { i18n },
        React.createElement(
          NodeFlowUIProvider,
          { value: { document: { nodes, runs: [] } } as never },
          React.createElement(NodeFlowHistoryPanel, {
            projectId: PROJECT,
            open: true,
            disabled: false,
            onClose: () => {},
            onInsert: () => "inserted" as const,
          }),
        ),
      ),
    );
  const view = render(tree([{ id: "n1", media: { id: G3, url: IMAGE } }]));
  const added = await view.findByRole("button", { name: /Add to canvas: prompt t-image/ });
  assert.equal((added as HTMLButtonElement).disabled, true);
  assert.equal(added.textContent, "Added to canvas");
  const other = view.getByRole("button", { name: /Add to canvas: prompt t-cover/ });
  assert.equal((other as HTMLButtonElement).disabled, false);

  view.rerender(tree([]));
  const again = view.getByRole("button", { name: /Add to canvas: prompt t-image/ });
  assert.equal((again as HTMLButtonElement).disabled, false);
  assert.equal(again.textContent, "Add to canvas");
});

test("a cover that 404s falls back to the poster, then the first frame, then the icon", async () => {
  const { view } = await mount();
  const thumb = await view.findByRole("button", { name: /View details: prompt t-cover/ });
  await waitFor(() => assert.ok(thumb.querySelector("img")));
  assert.match(thumb.querySelector("img")?.getAttribute("src") ?? "", /0_cover\.webp/);

  // Each failed frame advances one step down the chain (the poster step is skipped for hosts
  // the CDN cannot transform); it always ends at the type icon, never a broken image.
  for (let step = 0; step < 4 && !thumb.querySelector("[data-media-thumbnail-fallback]"); step++) {
    const frame = thumb.querySelector("img, video") as HTMLElement;
    fireEvent.error(frame);
    await waitFor(() => assert.notEqual(thumb.querySelector("img, video"), frame));
    if (step === 0)
      assert.doesNotMatch(thumb.querySelector("img")?.getAttribute("src") ?? "", /0_cover\.webp/);
  }
  assert.ok(thumb.querySelector('[data-media-thumbnail-fallback="video"]'));
  assert.ok(
    thumb.querySelector(".nf-history-play"),
    "an unrenderable cover still reads as a video",
  );
});

test("a viewer chunk that fails to load is contained: viewer closes, panel stays, retry works", async () => {
  const errors: unknown[] = [];
  const onWindowError = (event: ErrorEvent) => {
    errors.push(event.error);
    event.preventDefault();
  };
  window.addEventListener("error", onWindowError);
  const consoleError = console.error;
  console.error = () => {};
  try {
    historyViewerChunk.load = () =>
      Promise.reject(new Error("Failed to fetch dynamically imported module"));
    const { view } = await mount();
    const thumb = await view.findByRole("button", { name: /View details: prompt t-image/ });
    thumb.focus();
    fireEvent.click(thumb);

    assert.ok(await view.findByText(/Could not open the viewer/));
    assert.equal(view.queryByRole("dialog"), null);
    // The panel itself is intact (it did not bubble to a root boundary) and focus is back.
    assert.ok(view.getByRole("complementary", { name: "History" }));
    assert.equal(document.activeElement, thumb);

    // The next open loads the chunk again instead of replaying the cached rejection.
    historyViewerChunk.load = realViewerLoad;
    fireEvent.click(thumb);
    assert.ok(await view.findByRole("dialog"));
    assert.ok(view.getByRole("button", { name: "Zoom in" }));
  } finally {
    console.error = consoleError;
    window.removeEventListener("error", onWindowError);
  }
});

test("adding from the open viewer shows its feedback inside the viewer", async () => {
  let outcome: "inserted" | "failed" = "failed";
  const { view } = await mount({ onInsert: () => outcome });
  fireEvent.click(await view.findByRole("button", { name: /View details: prompt t-image/ }));
  const dialog = await view.findByRole("dialog");
  fireEvent.click(view.getByRole("button", { name: "Add to canvas" }));
  await waitFor(() =>
    assert.match(dialog.textContent ?? "", /Could not add this result to the canvas\./),
  );
  outcome = "inserted";
  fireEvent.click(view.getByRole("button", { name: "Add to canvas" }));
  await waitFor(() => assert.ok(dialog.querySelector('[role="status"][data-tone="success"]')));
  assert.equal(
    dialog.querySelector('a[target="_blank"]')?.getAttribute("rel"),
    "noopener noreferrer",
  );
});

test("switching accounts with a viewer open discards its media and actions immediately", async () => {
  const { view } = await mount();
  fireEvent.click(await view.findByRole("button", { name: /View details: prompt t-image/ }));
  const viewer = await view.findByRole("dialog");
  assert.ok(viewer.querySelector(`a[href="${IMAGE}"]`));
  pages = [{ tasks: [], nextCursor: null }];
  setTestSessionUser("user-b");
  assert.equal(viewer.isConnected, false, "the old viewer must not outlive its account");
  await waitFor(() => assert.equal(calls, 2));
  assert.equal(document.querySelector(`a[href="${IMAGE}"]`), null);
  assert.equal(view.queryByRole("dialog"), null);
});
