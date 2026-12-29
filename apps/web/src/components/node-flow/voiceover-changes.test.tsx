import assert from "node:assert/strict";
import test, { after, afterEach } from "node:test";
import { createNodeFlowDocument, type NodeFlowDocument } from "@repo/shared";
import { installDomTestGlobals } from "@/lib/dom-test-setup";
import { createNodeFlowNode } from "@/lib/node-flow";
import { buildNodeFlowTimeline, updateNodeFlowTimelineShot } from "@/lib/node-flow-timeline";

const dom = installDomTestGlobals();
const { useState } = await import("react");
const { act, cleanup, fireEvent, render } = await import("@testing-library/react");
const { I18nextProvider } = await import("react-i18next");
const i18next = await import("i18next");
const { nodeFlow } = await import("@/locales/en/node-flow");
const { useVoiceoverChanges } = await import("./voiceover-changes");
const { NodeFlowTimeline } = await import("./timeline");
const i18n = i18next.createInstance();
await i18n.init({ lng: "en", defaultNS: "nodeFlow", resources: { en: { nodeFlow } } });

afterEach(cleanup);
after(() => dom.restore());

function fixture() {
  const document = createNodeFlowDocument();
  document.nodes.push(
    createNodeFlowNode(
      "video",
      { x: 0, y: 0 },
      { id: "a", media: { id: "m-a", url: "https://cdn.test/a.mp4" } },
    ),
    createNodeFlowNode(
      "video",
      { x: 0, y: 200 },
      { id: "b", media: { id: "m-b", url: "https://cdn.test/b.mp4" } },
    ),
    createNodeFlowNode(
      "audio",
      { x: 300, y: 0 },
      {
        id: "voice",
        title: "Canvas voice",
        media: { id: "m", url: "https://cdn.test/node.wav" },
      },
    ),
  );
  return updateNodeFlowTimelineShot(document, "a", { narration: "Original", dialogue: "Dialogue" });
}

type Tab = "timeline" | "other";

// Both tab owners stay mounted in the dock. The shot controls unmount when the timeline hides.
function mount(canCommit = () => true) {
  let current = fixture();
  const uploads = new Map<string, () => void>();
  function Host({ tab }: { tab: Tab }) {
    const [document, setDocument] = useState(current);
    const beginVoiceoverChange = useVoiceoverChanges(buildNodeFlowTimeline(document).shots);
    const commit = (update: (value: NodeFlowDocument) => NodeFlowDocument) => {
      if (!canCommit()) return false;
      const next = update(current);
      if (next === current) return false;
      current = next;
      setDocument(next);
      return true;
    };
    return (
      <I18nextProvider i18n={i18n}>
        <NodeFlowTimeline
          document={document}
          beginVoiceoverChange={beginVoiceoverChange}
          open={tab === "timeline"}
          onChange={(next) => commit(() => next)}
          onCommit={commit}
          onUploadAudio={(file) =>
            new Promise((resolve) => {
              uploads.set(file.name, () =>
                resolve({ name: file.name, url: `https://cdn.test/${file.name}` }),
              );
            })
          }
        />
      </I18nextProvider>
    );
  }
  const view = render(<Host tab="timeline" />);
  const find = (selector: string) => {
    const element = view.container.querySelector<HTMLInputElement>(selector);
    assert.ok(element, selector);
    return element;
  };
  return {
    tab: async (tab: Tab) => act(async () => view.rerender(<Host tab={tab} />)),
    shot: (index = 0) => buildNodeFlowTimeline(current).shots[index],
    upload: (name: string, index = 1) => {
      fireEvent.click(view.container.querySelectorAll("[data-film-clip]")[index - 1]!);
      const input = find("[data-timeline-voiceover-upload-input]");
      fireEvent.change(input, { target: { files: [new File(["audio"], name)] } });
      assert.ok(uploads.has(name));
    },
    finish: async (name: string) => act(async () => uploads.get(name)?.()),
    click: async (attr: string) =>
      act(async () => {
        fireEvent.click(find(`[data-${attr}]`));
      }),
  };
}

test("a second upload after switching tabs wins even when the first finishes last", async () => {
  const film = mount();
  film.upload("first.wav");
  film.upload("other.wav", 2);
  await film.tab("other");
  await film.tab("timeline");
  film.upload("second.wav");
  await film.finish("second.wav");
  await film.finish("first.wav");
  assert.equal(film.shot()?.voiceoverName, "second.wav");
  await film.tab("other");
  await film.finish("other.wav");
  assert.equal(film.shot(1)?.voiceoverName, "other.wav");
});

test("picking a node and then clearing it supersedes an earlier upload", async () => {
  const film = mount();
  film.upload("first.wav");
  await act(async () => {
    fireEvent.click(window.document.querySelector("[data-timeline-voiceover-node]")!);
  });
  await act(async () => {
    fireEvent.click(window.document.querySelector('[data-voice-choice="voice"]')!);
  });
  assert.equal(film.shot()?.voiceoverNodeId, "voice");
  await film.click("timeline-voiceover-clear");
  await film.finish("first.wav");
  assert.equal(film.shot()?.voiceoverUrl, null);
});
