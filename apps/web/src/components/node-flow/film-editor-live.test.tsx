import assert from "node:assert/strict";
import test, { after, afterEach } from "node:test";
import { createNodeFlowDocument, type NodeFlowDocument } from "@repo/shared";
import { installDomTestGlobals } from "@/lib/dom-test-setup";
import { createNodeFlowNode } from "@/lib/node-flow";
import { setFilmComments, setFilmLive } from "@/lib/node-flow-film-live";
import { buildNodeFlowTimeline } from "@/lib/node-flow-timeline";

const dom = installDomTestGlobals();
const { useState } = await import("react");
const { cleanup, fireEvent, render } = await import("@testing-library/react");
const { I18nextProvider } = await import("react-i18next");
const i18n = (await import("i18next")).createInstance();
const { nodeFlow } = await import("@/locales/en/node-flow");
const { LiveSettings, LiveShot } = await import("./film-editor-live");
await i18n.init({ lng: "en", defaultNS: "nodeFlow", resources: { en: { nodeFlow } } });
afterEach(cleanup);
after(() => dom.restore());

const runId = "6f9619ff-8b86-4d01-b42d-00cf4fc964ff";
const prompt = '0-5s: he asks: "Did nobody call me?"\n5-10s: he says: "Thank you."';

function film(): NodeFlowDocument {
  const node = createNodeFlowNode(
    "video",
    { x: 0, y: 0 },
    {
      id: "clip",
      title: "First half",
      prompt,
      media: { id: "m", url: "https://cdn.test/clip.mp4", duration: 10 },
      video: { model: "muse-video-2", mode: "text", duration: 10, aspectRatio: "9:16" },
    },
  );
  const run = {
    id: runId,
    nodeId: "clip",
    taskId: null,
    error: null,
    status: "succeeded",
    results: [],
    promptParts: [{ type: "text", text: prompt }],
    request: { kind: "video", input: {} },
  } as never;
  const document = {
    ...createNodeFlowDocument(),
    nodes: [{ ...node, origin: { runId, mediaId: "m" } }],
    runs: [run],
  };
  return setFilmComments(setFilmLive(document, { host: "Friar Sand" }), "clip", [
    { kind: "chat", at: 1, name: "Pig", text: "I did call" },
    { kind: "gift", at: 6, name: "Horse", text: "hay", icon: "🌾", count: 9 },
  ]);
}

function setup() {
  const seen: { document: NodeFlowDocument; seeks: number[]; remade: unknown[][] } = {
    document: film(),
    seeks: [],
    remade: [],
  };
  function Panel() {
    const [document, setDocument] = useState(seen.document);
    seen.document = document;
    const plan = buildNodeFlowTimeline(document);
    const commit = (update: (current: NodeFlowDocument) => NodeFlowDocument) => {
      setDocument(update(seen.document));
      return true;
    };
    return (
      <I18nextProvider i18n={i18n}>
        <LiveSettings plan={plan} commit={commit} />
        <LiveShot
          document={document}
          shot={plan.shots[0]!}
          commit={commit}
          offset={3}
          clock={{ toClip: (at) => at + 0.5, toScript: (seconds) => seconds - 0.5 }}
          generating={false}
          onRemake={(...args) => seen.remade.push(args)}
          onSeek={(seconds) => seen.seeks.push(seconds)}
        />
      </I18nextProvider>
    );
  }
  return { seen, view: render(<Panel />) };
}
const comments = (document: NodeFlowDocument) => document.timeline?.shots[0]?.comments ?? [];

test("a changed line offers to make the clip again, and only then", () => {
  const { seen, view } = setup();
  assert.equal(view.queryByRole("button", { name: /make this clip again/i }), null);
  const line = view.getByLabelText("Line 1");
  fireEvent.change(line, { target: { value: "Is there no cake?" } });
  assert.match(seen.document.nodes[0]!.draft.prompt, /"Is there no cake\?"/);
  fireEvent.click(view.getByRole("button", { name: /make this clip again/i }));
  const [nodeId, price] = seen.remade[0]!;
  assert.equal(nodeId, "clip");
  assert.equal(price, 180_000);
  fireEvent.change(line, { target: { value: "Did nobody call me?" } });
  assert.equal(view.queryByRole("button", { name: /make this clip again/i }), null);
});

test("a comment opens at its moment and can be rewritten, moved and deleted", () => {
  const { seen, view } = setup();
  fireEvent.click(view.getByRole("button", { name: /I did call/ }));
  assert.deepEqual(seen.seeks, [1.5]);
  fireEvent.change(view.getByLabelText("Comment"), { target: { value: "We called twice" } });
  assert.equal(comments(seen.document)[0]?.text, "We called twice");
  const time = view.getByLabelText("Appears at (seconds)");
  fireEvent.change(time, { target: { value: "8" } });
  assert.equal(comments(seen.document)[0]?.at, 1);
  fireEvent.blur(time);
  assert.deepEqual(
    comments(seen.document).map(({ at }) => at),
    [6, 7.5],
  );
  assert.equal((view.getByLabelText("Comment") as HTMLInputElement).value, "We called twice");
  fireEvent.click(view.getByRole("button", { name: "Delete this comment" }));
  assert.deepEqual(
    comments(seen.document).map(({ name }) => name),
    ["Horse"],
  );
});

test("a new comment is placed at the playhead and opened", () => {
  const { seen, view } = setup();
  fireEvent.click(view.getByRole("button", { name: "Add" }));
  assert.deepEqual(
    comments(seen.document).map(({ at }) => at),
    [1, 2.5, 6],
  );
  assert.equal((view.getByLabelText("Comment") as HTMLInputElement).value, "");
});

test("the livestream can be renamed and switched off", () => {
  const { seen, view } = setup();
  fireEvent.change(view.getByLabelText("Host"), { target: { value: "Printer" } });
  assert.equal(seen.document.timeline?.live?.host, "Printer");
  fireEvent.click(view.getByRole("switch"));
  assert.equal(seen.document.timeline?.live?.enabled, false);
  assert.equal(view.queryByLabelText("Host"), null);
  assert.equal(comments(seen.document).length, 2);
});
