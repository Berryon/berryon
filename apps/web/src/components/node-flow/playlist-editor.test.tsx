import assert from "node:assert/strict";
import test, { after, afterEach } from "node:test";
import { createNodeFlowDocument, type NodeFlowDocument } from "@repo/shared";
import { installDomTestGlobals } from "@/lib/dom-test-setup";
import { createNodeFlowNode } from "@/lib/node-flow";
import {
  createNodeFlowPlaylist,
  getNodeFlowPlaylistClips,
  setNodeFlowPlaylistClipTrim,
} from "@/lib/node-flow-playlist";
import type { NodeFlowPlaylistEditorProps } from "./playlist-editor";

const dom = installDomTestGlobals();
const { cleanup, render, fireEvent } = await import("@testing-library/react");
const { I18nextProvider } = await import("react-i18next");
const i18n = (await import("i18next")).createInstance();
const { NodeFlowPlaylistEditor } = await import("./playlist-editor");
await i18n.init({ lng: "en", resources: {} });

afterEach(cleanup);
after(() => dom.restore());

test("pan and save preserve a paused playhead for splitting, changing trim still seeks", () => {
  const source = createNodeFlowDocument();
  const video = createNodeFlowNode("video", { x: 0, y: 0 }, { id: "source" });
  video.media = { id: "v", url: "data:video/mp4;base64,AAAA", duration: 5 };
  source.nodes.push(video);
  let doc = createNodeFlowPlaylist(source, ["source"], { id: "list" }).document;
  const editor = {
    selectedIds: [],
    commit: (update: (current: NodeFlowDocument) => NodeFlowDocument) => {
      doc = update(doc);
      return true;
    },
  } as unknown as NodeFlowPlaylistEditorProps["editor"];
  const panel = () => (
    <I18nextProvider i18n={i18n}>
      <NodeFlowPlaylistEditor document={doc} editor={editor} playlistId="list" onClose={() => {}} />
    </I18nextProvider>
  );
  const { container, rerender } = render(panel());
  const preview = container.querySelector("video")!;
  preview.currentTime = 2;
  doc = { ...doc, viewport: { ...doc.viewport, x: 200 }, revision: doc.revision + 1 };
  rerender(panel());
  assert.equal(preview.currentTime, 2);
  fireEvent.click(container.querySelector("[data-playlist-split]")!);
  assert.deepEqual(
    getNodeFlowPlaylistClips(doc, "list").map((c) => c.trimStart),
    [0, 2],
  );
  doc = setNodeFlowPlaylistClipTrim(doc, "list", 0, 1, 2);
  rerender(panel());
  assert.equal(preview.currentTime, 1);
});
