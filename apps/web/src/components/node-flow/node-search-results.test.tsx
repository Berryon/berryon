import assert from "node:assert/strict";
import test, { after, afterEach, beforeEach } from "node:test";
import { installDomTestGlobals } from "@/lib/dom-test-setup";

const dom = installDomTestGlobals();
const React = await import("react");
const { cleanup, fireEvent, render, screen } = await import("@testing-library/react");
const { I18nextProvider } = await import("react-i18next");
const i18next = await import("i18next");
const { NodeFlowSearchResults } = await import("./node-search-results");
const { createNodeFlowNode } = await import("@/lib/node-flow");
const { queryNodes } = await import("@/lib/node-flow-search");

const { nodeFlow: nodeFlowEn } = await import("@/locales/en/node-flow");

const i18n = i18next.createInstance();
await i18n.init({
  lng: "en",
  fallbackLng: "en",
  defaultNS: "nodeFlow",
  resources: { en: { nodeFlow: { nodeSearch: nodeFlowEn.nodeSearch } } },
});

const nodes = [
  createNodeFlowNode(
    "image",
    { x: 0, y: 0 },
    { id: "img-1", title: "产品图", media: { id: "m1", url: "https://img.berryon.art/a.png" } },
  ),
  createNodeFlowNode(
    "video",
    { x: 300, y: 0 },
    { id: "vid-1", title: "产品视频", media: { id: "m2", url: "https://img.berryon.art/b.mp4" } },
  ),
  createNodeFlowNode(
    "audio",
    { x: 600, y: 0 },
    { id: "aud-1", title: "产品音频", media: { id: "m3", url: "https://img.berryon.art/c.mp3" } },
  ),
  createNodeFlowNode("text", { x: 900, y: 0 }, { id: "txt-1", title: "产品文本", text: "copy" }),
];
const results = queryNodes(nodes, "产品", []);
const listId = "nf-search-test";

beforeEach(() => cleanup());
afterEach(() => cleanup());
after(() => dom.restore());

function renderResults(active = 0, onLocate: (result: unknown) => void = () => {}) {
  render(
    React.createElement(
      I18nextProvider,
      { i18n },
      React.createElement(NodeFlowSearchResults, {
        results,
        query: "产品",
        active,
        listId,
        onHover: () => {},
        onLocate,
      }),
    ),
  );
}

test("search results render thumbnails, highlights and row types", () => {
  renderResults(0);
  const options = screen.getAllByRole("option");
  assert.equal(options.length, results.length);
  assert.equal(options[0]?.getAttribute("aria-selected"), "true");
  assert.equal(options[1]?.getAttribute("aria-selected"), "false");

  const imageRow = options.find((row) => row.textContent?.includes("产品图"));
  assert.ok(imageRow);
  const image = imageRow.querySelector("img");
  assert.ok(image);
  assert.match(image.getAttribute("src") ?? "", /a\.png/);
  assert.equal(image.getAttribute("crossorigin"), "anonymous");

  const videoRow = options.find((row) => row.textContent?.includes("产品视频"));
  assert.ok(videoRow);
  const video = videoRow.querySelector("video");
  assert.ok(video);
  assert.equal(video.getAttribute("preload"), "metadata");
  assert.equal(video.muted, true);
  assert.equal(video.querySelector("track")?.getAttribute("kind"), "captions");

  for (const label of ["产品音频", "产品文本"]) {
    const row = options.find((option) => option.textContent?.includes(label));
    assert.ok(row);
    assert.equal(row.querySelector("img"), null);
    assert.equal(row.querySelector("video"), null);
    assert.ok(row.querySelector("svg"));
  }
  assert.ok(imageRow.querySelector("mark")?.textContent === "产品");
});

test("search results call onLocate with the clicked node", () => {
  const located: string[] = [];
  renderResults(0, (result) => {
    located.push((result as { node: { id: string } }).node.id);
  });
  const options = screen.getAllByRole("option");
  const imageRow = options.find((row) => row.textContent?.includes("产品图"));
  assert.ok(imageRow);
  fireEvent.click(imageRow);
  assert.deepEqual(located, ["img-1"]);
});

test("search results report hovered row index", () => {
  const hovered: number[] = [];
  render(
    React.createElement(
      I18nextProvider,
      { i18n },
      React.createElement(NodeFlowSearchResults, {
        results,
        query: "产品",
        active: 0,
        listId,
        onHover: (index: number) => hovered.push(index),
        onLocate: () => {},
      }),
    ),
  );
  const options = screen.getAllByRole("option");
  fireEvent.pointerMove(options[2] as Element);
  assert.deepEqual(hovered, [2]);
});

test("search results show the empty status when nothing matches", () => {
  render(
    React.createElement(
      I18nextProvider,
      { i18n },
      React.createElement(NodeFlowSearchResults, {
        results: [],
        query: "missing",
        active: 0,
        listId,
        onHover: () => {},
        onLocate: () => {},
      }),
    ),
  );
  const status = screen.getByRole("status");
  assert.equal(status.textContent, "No matching nodes");
  assert.equal(screen.queryByRole("listbox"), null);
});
