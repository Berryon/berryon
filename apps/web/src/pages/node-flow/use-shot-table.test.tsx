import assert from "node:assert/strict";
import test, { after, afterEach } from "node:test";
import {
  createNodeFlowDocument,
  FLOW_SHOTS_MICRO_USD,
  type FlowShotsRequest,
  type FlowShotsResponse,
  type NodeFlowDocument,
} from "@repo/shared";
import { installDomTestGlobals } from "@/lib/dom-test-setup";
import { createNodeFlowNode } from "@/lib/node-flow";

const dom = installDomTestGlobals();
const { act, cleanup, renderHook } = await import("@testing-library/react");
const { I18nextProvider } = await import("react-i18next");
const i18n = (await import("i18next")).createInstance();
const { nodeFlow } = await import("@/locales/en/node-flow");
const { NEW_SHOT_TABLE, useShotTable } = await import("./use-shot-table");
await i18n.init({ lng: "en", defaultNS: "nodeFlow", resources: { en: { nodeFlow } } });
afterEach(cleanup);
after(() => dom.restore());

const FORMAT = { aspectRatio: "9:16" as const, videoModel: "muse-video-2" };
const answer: FlowShotsResponse = {
  cast: [],
  shots: [{ scene: "A shop", motion: "", line: "", speaker: "", seconds: 3, cast: [] }],
};

function setup(
  respond: (input: FlowShotsRequest) => Promise<FlowShotsResponse>,
  accepts: (document: NodeFlowDocument) => boolean = () => true,
) {
  let document: NodeFlowDocument = createNodeFlowDocument();
  const requests: FlowShotsRequest[] = [];
  const commit = (update: (value: NodeFlowDocument) => NodeFlowDocument) => {
    const next = update(document);
    if (!accepts(next)) return false;
    document = next;
    return true;
  };
  const editor = {
    commit,
    getNewNodeDraft: () => ({}),
    addNode: () => {
      const node = createNodeFlowNode("text", { x: 0, y: 0 }, { id: "made" });
      document = { ...document, nodes: [...document.nodes, node] };
      return node;
    },
  } as unknown as Parameters<typeof useShotTable>[0]["editor"];
  const view = renderHook(
    () =>
      useShotTable({
        projectId: "p",
        editor,
        readDocument: () => document,
        billed: true,
        request: (input) => {
          requests.push(input);
          return respond(input);
        },
      }),
    { wrapper: ({ children }) => <I18nextProvider i18n={i18n}>{children}</I18nextProvider> },
  );
  return { view, requests, read: () => document };
}

test("a pasted script becomes a node with its table, even when the dialog is closed meanwhile", async () => {
  let finish = (_value: FlowShotsResponse) => {};
  const { view, requests, read } = setup(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  );
  act(() => view.result.current.open());
  assert.equal(view.result.current.openId, NEW_SHOT_TABLE);
  let running = Promise.resolve();
  act(() => {
    running = view.result.current.breakDown(NEW_SHOT_TABLE, " INT. SHOP ", FORMAT);
  });
  assert.equal(view.result.current.openId, "made");
  assert.ok(view.result.current.working.has("made"));
  assert.deepEqual(requests, [
    { projectId: "p", script: "INT. SHOP", approvedMicroUsd: FLOW_SHOTS_MICRO_USD },
  ]);
  act(() => view.result.current.close());
  await act(async () => {
    finish(answer);
    await running;
  });
  const [node] = read().nodes;
  assert.equal(node?.text, " INT. SHOP ");
  assert.equal(node?.shots?.shots[0]?.scene, "A shop");
  assert.equal(node?.shots?.shots[0]?.seconds, 4);
  assert.equal(view.result.current.working.size, 0);
});

test("a failed breakdown keeps the script and says what happened", async () => {
  const { view, read } = setup(() => Promise.reject(new Error("truncated at token limit")));
  await act(() => view.result.current.breakDown(NEW_SHOT_TABLE, "INT. SHOP", FORMAT));
  assert.equal(read().nodes[0]?.text, "INT. SHOP");
  assert.equal(read().nodes[0]?.shots, undefined);
  assert.equal(
    view.result.current.errors.made?.message,
    "That did not work, and you were not charged. Try again.",
  );
});

test("an empty table needs no request", () => {
  const { view, requests, read } = setup(() => Promise.resolve(answer));
  act(() => view.result.current.startEmpty(NEW_SHOT_TABLE, "", FORMAT));
  assert.equal(read().nodes[0]?.shots?.shots.length, 1);
  assert.equal(requests.length, 0);
});

test("a paid breakdown the canvas cannot hold is kept for the next try", async () => {
  let room = false;
  const { view, requests, read } = setup(
    () => Promise.resolve(answer),
    (document) => room || !document.nodes.some((node) => node.shots),
  );
  await act(() => view.result.current.breakDown(NEW_SHOT_TABLE, "INT. SHOP", FORMAT));
  assert.match(view.result.current.errors.made?.message ?? "", /not be charged twice/);
  room = true;
  await act(() => view.result.current.breakDown("made", "INT. SHOP", FORMAT));
  assert.equal(read().nodes[0]?.shots?.shots.length, 1);
  assert.equal(requests.length, 1);
});
