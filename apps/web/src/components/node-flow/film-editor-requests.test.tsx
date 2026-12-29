import assert from "node:assert/strict";
import test, { after, afterEach } from "node:test";
import { createNodeFlowDocument, type NodeFlowDocument } from "@repo/shared";
import { installDomTestGlobals } from "@/lib/dom-test-setup";
import { applyFilmAudio } from "@/lib/flow-agent-film";
import { createNodeFlowNode } from "@/lib/node-flow";
import type { FilmEditorRequest } from "./timeline";

const dom = installDomTestGlobals();
const { cleanup, fireEvent, render } = await import("@testing-library/react");
const { I18nextProvider } = await import("react-i18next");
const i18n = (await import("i18next")).createInstance();
const { nodeFlow } = await import("@/locales/en/node-flow");
const { NodeFlowTimeline } = await import("./timeline");
await i18n.init({ lng: "en", defaultNS: "nodeFlow", resources: { en: { nodeFlow } } });
afterEach(cleanup);
after(() => dom.restore());

const base: NodeFlowDocument = {
  ...createNodeFlowDocument(),
  nodes: ["a", "b"].map((id, index) =>
    createNodeFlowNode(
      "video",
      { x: index * 600, y: 0 },
      { id, title: id, media: { id, url: `https://cdn.test/${id}.mp4`, duration: 4 } },
    ),
  ),
};
const spoken = applyFilmAudio(
  base,
  {
    voice: { model: "minimax-speech-2.8", voiceId: "Calm_Woman", speed: 1 },
    lines: [{ nodeId: "b", text: "Good morning" }],
  },
  { voice: (title) => title, music: "" },
);
assert.ok("document" in spoken);
const { document, nodeIds } = spoken;

function setup(props: { request?: FilmEditorRequest; failed?: boolean; onVoice?: () => void }) {
  const picked: (string | undefined)[] = [];
  let handled = 0;
  const view = render(
    <I18nextProvider i18n={i18n}>
      <NodeFlowTimeline
        document={document}
        onChange={() => true}
        request={props.request}
        onRequestHandled={() => {
          handled += 1;
        }}
        failedVoiceIds={new Set(props.failed ? nodeIds : [])}
        onRequestVoice={props.onVoice}
        onSelectedShotChange={(id) => picked.push(id)}
      />
    </I18nextProvider>,
  );
  return { ...view, picked, handled: () => handled };
}

test("a request from the Agent panel selects the shot in the film", () => {
  const { container, picked, handled } = setup({ request: { shotId: "b" } });
  assert.equal(
    container.querySelector('[data-film-clip="b"]')?.getAttribute("aria-pressed"),
    "true",
  );
  assert.equal(picked.at(-1), "b");
  assert.equal(handled(), 1);
});

test("Play from start opens the film playing", () => {
  const { getAllByRole, handled } = setup({ request: { play: true } });
  assert.ok(getAllByRole("button", { name: "Pause" }).length > 0);
  assert.equal(handled(), 1);
});

test("a voice that was not generated says so and is retried from the inspector", () => {
  let asked = 0;
  const waiting = setup({});
  const lane = () => waiting.container.querySelector('[data-film-voice="b"]');
  assert.equal(lane()?.getAttribute("data-state"), "pending");
  waiting.unmount();
  const { container } = setup({
    failed: true,
    onVoice: () => {
      asked += 1;
    },
  });
  const block = container.querySelector<HTMLElement>('[data-film-voice="b"]')!;
  assert.equal(block.getAttribute("data-state"), "failed");
  assert.match(block.textContent ?? "", /This line was not generated/);
  fireEvent.click(block);
  assert.ok(container.querySelector("[data-film-voice-failed]"));
  const retry = container.querySelector<HTMLElement>("[data-film-request-voice]")!;
  assert.equal(retry.textContent, "Generate voiceover $0.0015");
  fireEvent.click(retry);
  assert.equal(asked, 1);
});
