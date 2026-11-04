import assert from "node:assert/strict";
import test, { after, afterEach, beforeEach } from "node:test";
import { createNodeFlowDocument, type NodeFlowDocument, type NodeFlowNode } from "@repo/shared";
import { installDomTestGlobals } from "@/lib/dom-test-setup";

const dom = installDomTestGlobals();
const React = await import("react");
const { cleanup, fireEvent, render, screen } = await import("@testing-library/react");
const { I18nextProvider } = await import("react-i18next");
const i18next = await import("i18next");
const { nodeFlow: nodeFlowEn } = await import("@/locales/en/node-flow");
const { createNodeFlowNode } = await import("@/lib/node-flow");
const { createNodeFlowPlaylist, removeNodeFlowPlaylistClip } = await import(
  "@/lib/node-flow-playlist"
);
const { NodeFlowPlaylistNodeCard } = await import("./playlist-node");

const i18n = i18next.createInstance();
await i18n.init({
  lng: "en",
  fallbackLng: "en",
  defaultNS: "nodeFlow",
  resources: { en: { nodeFlow: nodeFlowEn } },
});

const CDN = "https://img.berryon.art";
const opened: string[] = [];

function videoNode(id: string, x: number, duration: number, withMedia = true): NodeFlowNode {
  const node = createNodeFlowNode(
    "video",
    { x, y: 0 },
    {
      id,
      title: id,
      prompt: `Prompt ${id}`,
      video: {
        model: "veo-3.1-fast-generate-preview",
        mode: "text",
        duration,
        aspectRatio: "16:9",
      },
    },
  );
  if (withMedia) node.media = { id: `media-${id}`, url: `${CDN}/${id}.mp4` };
  return node;
}

function playlistDocument(durations: number[] = [4, 6, 5]): {
  document: NodeFlowDocument;
  playlistId: string;
} {
  const document = createNodeFlowDocument();
  const ids = durations.map((duration, index) => {
    const node = videoNode(`clip-${index + 1}`, index * 400, duration);
    document.nodes.push(node);
    return node.id;
  });
  const created = createNodeFlowPlaylist(document, ids, {
    id: "playlist-1",
    title: "Opening cut",
    position: { x: 800, y: 0 },
  });
  assert.ok(created.playlistId);
  return { document: created.document, playlistId: created.playlistId };
}

function playlistNode(document: NodeFlowDocument, playlistId: string): NodeFlowNode {
  const node = document.nodes.find((candidate) => candidate.id === playlistId);
  assert.ok(node);
  return node;
}

function renderCard(document: NodeFlowDocument, playlistId: string) {
  return render(
    React.createElement(
      I18nextProvider,
      { i18n },
      React.createElement(NodeFlowPlaylistNodeCard, {
        document,
        node: playlistNode(document, playlistId),
        onOpen: (id: string) => opened.push(id),
      }),
    ),
  );
}

beforeEach(() => {
  opened.length = 0;
  cleanup();
});
afterEach(() => cleanup());
after(() => dom.restore());

test("the playlist node card shows title, clip count, total duration and thumbnails", () => {
  const { document, playlistId } = playlistDocument();
  const { container } = renderCard(document, playlistId);
  assert.ok(container.querySelector("[data-playlist-node]"));
  assert.match(container.textContent ?? "", /Opening cut/);
  assert.equal(
    container.querySelector("[data-playlist-node-count]")?.textContent,
    nodeFlowEn.playlist.clips.replace("{{count}}", "3"),
  );
  assert.equal(
    container.querySelector("[data-playlist-node-total]")?.textContent,
    nodeFlowEn.playlist.total.replace("{{seconds}}", "15.0"),
  );
  const thumbs = container.querySelectorAll(".nf-playlist-node-thumb");
  assert.equal(thumbs.length, 3);
  assert.equal(container.querySelectorAll(".nf-playlist-node-thumb video").length, 3);
  fireEvent.click(container.querySelector("[data-playlist-open]") as Element);
  assert.deepEqual(opened, [playlistId]);
});

test("an empty playlist renders the empty state", () => {
  const { document, playlistId } = playlistDocument([4]);
  const emptied = removeNodeFlowPlaylistClip(document, playlistId, 0);
  const { container } = renderCard(emptied, playlistId);
  assert.equal(screen.getByText(nodeFlowEn.playlist.empty).textContent, nodeFlowEn.playlist.empty);
  assert.equal(
    container.querySelector("[data-playlist-node-count]")?.textContent,
    nodeFlowEn.playlist.clips.replace("{{count}}", "0"),
  );
  assert.equal(container.querySelectorAll(".nf-playlist-node-thumb").length, 0);
});
