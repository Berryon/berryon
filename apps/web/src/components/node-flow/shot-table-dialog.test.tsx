import assert from "node:assert/strict";
import test, { after, afterEach } from "node:test";
import {
  createNodeFlowDocument,
  type FlowShotsResponse,
  type NodeFlowDocument,
} from "@repo/shared";
import { installDomTestGlobals } from "@/lib/dom-test-setup";
import { createNodeFlowNode } from "@/lib/node-flow";
import { createShotTable, placeShotTable, setShotTable } from "@/lib/node-flow-shots";
import type { NodeFlowEditor } from "@/pages/node-flow/use-node-flow-editor";

const dom = installDomTestGlobals();
const React = await import("react");
const { cleanup, fireEvent, render, waitFor } = await import("@testing-library/react");
const { QueryClient, QueryClientProvider } = await import("@tanstack/react-query");
const { I18nextProvider } = await import("react-i18next");
const i18n = (await import("i18next")).createInstance();
const { nodeFlow } = await import("@/locales/en/node-flow");
const { canvas } = await import("@/locales/en/canvas");
const { common } = await import("@/locales/en/common");
const { DialogsProvider } = await import("@/components/common/dialogs");
const { useShotTable } = await import("@/pages/node-flow/use-shot-table");
const { ShotTableDialog } = await import("./shot-table-dialog");
await i18n.init({
  lng: "en",
  defaultNS: "nodeFlow",
  resources: { en: { canvas, common, nodeFlow } },
});
afterEach(cleanup);
after(() => dom.restore());

const answer: FlowShotsResponse = {
  cast: [{ name: "Lin", look: "Green apron" }],
  shots: [
    { scene: "Lin naps", motion: "Push in", line: "", speaker: "", seconds: 4, cast: ["Lin"] },
    { scene: "Rain", motion: "Drops run", line: "Still open?", speaker: "", seconds: 5, cast: [] },
  ],
};

function setup(
  start: "script" | "table" | NodeFlowDocument,
  voices = { ready: true, accepted: true },
) {
  let document: NodeFlowDocument = {
    ...createNodeFlowDocument(),
    nodes: [createNodeFlowNode("text", { x: 0, y: 0 }, { id: "t", text: "INT. SHOP" })],
  };
  if (start === "table")
    document = setShotTable(
      document,
      "t",
      createShotTable(answer, { aspectRatio: "16:9", videoModel: "muse-video-2" }),
    );
  const calls: Record<string, unknown[]> = { reveal: [], generate: [], voices: [] };
  if (typeof start === "object") document = start;
  function Host() {
    const [, bump] = React.useReducer((value: number) => value + 1, 0);
    const editor = {
      commit: (update: (value: NodeFlowDocument) => NodeFlowDocument) => {
        const next = update(document);
        if (next === document) return false;
        document = next;
        bump();
        return true;
      },
      getNewNodeDraft: () => ({}),
      getImageModelDraft: () => null,
    } as unknown as NodeFlowEditor;
    const controller = useShotTable({
      projectId: "p",
      editor,
      readDocument: () => document,
      billed: true,
      request: async () => answer,
    });
    return (
      <>
        <button type="button" onClick={() => controller.open("t")}>
          open
        </button>
        <ShotTableDialog
          controller={controller}
          document={document}
          editor={editor}
          locked={false}
          onReveal={(ids) => calls.reveal?.push(ids)}
          onGenerate={(id) => calls.generate?.push(id)}
          onRunNode={() => {}}
          voicesReady={voices.ready}
          onVoices={(lines) => {
            calls.voices?.push(lines);
            return voices.accepted;
          }}
          onOpenFilm={() => {}}
        />
      </>
    );
  }
  const view = render(
    <QueryClientProvider client={new QueryClient()}>
      <I18nextProvider i18n={i18n}>
        <DialogsProvider>
          <Host />
        </DialogsProvider>
      </I18nextProvider>
    </QueryClientProvider>,
  );
  fireEvent.click(view.getByRole("button", { name: "open" }));
  return { view, calls, read: () => document };
}

test("a script turns into rows, and one button puts them on the canvas", async () => {
  const { view, calls, read } = setup("script");
  const script = view.getByRole("textbox", { name: "Script" }) as HTMLTextAreaElement;
  assert.equal(script.value, "INT. SHOP");
  fireEvent.click(view.getByRole("button", { name: /Break into shots/ }));
  await waitFor(() => view.getByRole("listitem", { name: "Shot 2" }));
  view.getByText("2 shots · 9 s");
  fireEvent.click(view.getByRole("button", { name: "Add to canvas" }));
  await waitFor(() => assert.equal(view.queryByRole("dialog"), null));
  assert.equal((calls.reveal?.[0] as string[] | undefined)?.length, 5);
  fireEvent.click(view.getByRole("button", { name: "open" }));
  fireEvent.click(view.getByRole("button", { name: /^Generate pictures/ }));
  assert.deepEqual(calls.generate, [read().groups?.[0]?.id]);
});

test("a cell saves on blur, and typing survives closing the dialog", async () => {
  const { view, read } = setup("table");
  const scene = view.getByRole("textbox", { name: "Shot 1, Picture" });
  fireEvent.focus(scene);
  fireEvent.change(scene, { target: { value: "Lin wakes up" } });
  assert.equal(read().nodes[0]?.shots?.shots[0]?.scene, "Lin naps");
  fireEvent.blur(scene);
  assert.equal(read().nodes[0]?.shots?.shots[0]?.scene, "Lin wakes up");
  const line = view.getByRole("textbox", { name: "Shot 2, Line" });
  fireEvent.change(line, { target: { value: "Anyone here?" } });
  fireEvent.click(view.getByRole("button", { name: "Close" }));
  await waitFor(() => assert.equal(view.queryByRole("dialog"), null));
  assert.equal(read().nodes[0]?.shots?.shots[1]?.line, "Anyone here?");
});

test("breaking the script down again asks before it replaces rows", async () => {
  const { view, read } = setup("table");
  const before = read().nodes[0]?.shots;
  fireEvent.click(view.getByRole("button", { name: "Script" }));
  fireEvent.click(view.getByRole("button", { name: /Break down again/ }));
  await waitFor(() => view.getByText("Replace the shots?"));
  assert.equal(read().nodes[0]?.shots, before);
});

function finishedFilm(): NodeFlowDocument {
  const table = createShotTable(answer, { aspectRatio: "16:9", videoModel: "muse-video-2" });
  const titles = {
    image: String,
    video: String,
    imageGroup: "Pictures",
    videoGroup: "Clips",
    castSheet: "Sheet",
    castReference: "Cast:",
    stillMotion: "Slow",
    speech: (speaker: string, line: string) => `${speaker}: ${line}`,
    silence: "Silent",
  };
  const base = {
    ...createNodeFlowDocument(),
    nodes: [createNodeFlowNode("text", { x: 0, y: 0 }, { id: "t", text: "INT. SHOP" })],
  };
  const placed = placeShotTable(setShotTable(base, "t", table), "t", { titles });
  assert.ok(!("error" in placed));
  return {
    ...placed.document,
    nodes: placed.document.nodes.map((node) =>
      node.type === "text"
        ? node
        : { ...node, media: { id: node.id, url: `https://img.berryon.ai/${node.id}` } },
    ),
  };
}

test("the voice step waits until it can start, and keeps the table open if it cannot", async () => {
  const waiting = setup(finishedFilm(), { ready: false, accepted: true });
  const button = waiting.view.getByRole("button", { name: "Generate voices" });
  assert.equal((button as HTMLButtonElement).disabled, true);
  cleanup();

  const refused = setup(finishedFilm(), { ready: true, accepted: false });
  fireEvent.click(refused.view.getByRole("button", { name: "Generate voices" }));
  assert.equal(refused.calls.voices?.length, 1);
  assert.ok(refused.view.getByRole("dialog"));
  cleanup();

  const accepted = setup(finishedFilm());
  fireEvent.click(accepted.view.getByRole("button", { name: "Generate voices" }));
  await waitFor(() => assert.equal(accepted.view.queryByRole("dialog"), null));
});
