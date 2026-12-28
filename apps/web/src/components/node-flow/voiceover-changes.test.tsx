import assert from "node:assert/strict";
import test, { after, afterEach } from "node:test";
import { createNodeFlowDocument, type NodeFlowDocument } from "@repo/shared";
import { installDomTestGlobals } from "@/lib/dom-test-setup";
import { createNodeFlowNode } from "@/lib/node-flow";
import { buildNodeFlowTimeline, updateNodeFlowTimelineShot } from "@/lib/node-flow-timeline";
import type { NodeFlowVoiceoverAsset } from "@/lib/node-flow-tts";

const dom = installDomTestGlobals();
const { useState } = await import("react");
const { act, cleanup, fireEvent, render } = await import("@testing-library/react");
const { I18nextProvider } = await import("react-i18next");
const i18next = await import("i18next");
const { nodeFlow } = await import("@/locales/en/node-flow");
const { NodeFlowAudioPanel } = await import("./audio-panel");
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

type Tab = "timeline" | "storyboard" | "voiceover";

// Both tab owners stay mounted in the dock. The shot controls unmount when the timeline hides.
function mount(canCommit = () => true) {
  let current = fixture();
  const uploads = new Map<string, () => void>();
  let finishGeneration!: () => void;
  const library = {
    id: "asset",
    title: "Library",
    url: "https://cdn.test/library.wav",
    duration: 2,
  };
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
        <NodeFlowAudioPanel
          ownerId="owner-a"
          document={document}
          beginVoiceoverChange={beginVoiceoverChange}
          open={tab === "voiceover"}
          editor={{ commit } as never}
          locked={false}
          loadAudioAssets={async () => [library]}
          generateVoiceover={() =>
            new Promise<NodeFlowVoiceoverAsset>((resolve) => {
              finishGeneration = () =>
                resolve({
                  assetId: "tts",
                  title: "Generated",
                  url: "https://cdn.test/tts.wav",
                  durationSeconds: 2,
                  mimeType: "audio/wav",
                });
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
    finishGeneration: async () => act(async () => finishGeneration()),
    click: async (attr: string) =>
      act(async () => {
        fireEvent.click(find(`[data-${attr}]`));
      }),
    change: (attr: string, value: string) =>
      fireEvent.change(find(`[data-${attr}]`), { target: { value } }),
    text: () => find("[data-audio-text]").value,
  };
}

test("a second upload after switching tabs wins even when the first finishes last", async () => {
  const film = mount();
  film.upload("first.wav");
  film.upload("other.wav", 2);
  await film.tab("storyboard");
  await film.tab("timeline");
  film.upload("second.wav");
  await film.finish("second.wav");
  await film.finish("first.wav");
  assert.equal(film.shot()?.voiceoverName, "second.wav");
  await film.tab("storyboard");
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

test("an unedited voiceover follows subtitles and dialogue while a typed draft survives", async () => {
  const film = mount();
  await film.tab("voiceover");
  assert.equal(film.text(), "Original");
  await film.tab("timeline");
  film.change("timeline-narration", "Updated");
  await film.tab("voiceover");
  assert.equal(film.text(), "Updated");
  film.change("audio-text", "  My draft  ");
  await film.tab("timeline");
  film.change("timeline-narration", "Newer");
  await film.tab("voiceover");
  assert.equal(film.text(), "  My draft  ");
  film.change("audio-text", "Newer");
  await film.tab("timeline");
  film.change("timeline-narration", "");
  await film.tab("voiceover");
  assert.equal(film.text(), "Dialogue");
  film.change("audio-text", " Dialogue ");
  assert.equal(film.text(), " Dialogue ");
  await film.tab("timeline");
  film.change("timeline-narration", "Final");
  await film.tab("voiceover");
  assert.equal(film.text(), "Final");
});

test("a passing subtitle match cannot discard the handwritten voiceover", async () => {
  const film = mount();
  await film.tab("voiceover");
  film.change("audio-text", "Hello");
  await film.tab("timeline");
  for (const value of ["H", "Hell", "Hello", "Hello world"]) {
    film.change("timeline-narration", value);
  }
  await film.tab("voiceover");
  assert.equal(film.text(), "Hello");
});

test("library music leaves an upload alone but choosing a voice replaces it", async () => {
  const film = mount();
  film.upload("first.wav");
  await film.tab("voiceover");
  await film.click("audio-asset-use-music");
  await film.finish("first.wav");
  assert.equal(film.shot()?.voiceoverName, "first.wav");
  await film.click("audio-clear-voice");
  await film.tab("timeline");
  film.upload("second.wav");
  await film.tab("voiceover");
  await film.click("audio-asset-use-voice");
  await film.finish("second.wav");
  assert.equal(film.shot()?.voiceoverName, "Library");
});

test("starting TTS supersedes an upload before either finishes", async () => {
  const film = mount();
  film.upload("first.wav");
  await film.tab("voiceover");
  await film.click("audio-generate");
  await film.finish("first.wav");
  assert.equal(film.shot()?.voiceoverUrl, null);
  await film.tab("timeline");
  await film.finishGeneration();
  assert.equal(film.shot()?.voiceoverName, "Generated");
});

test("clearing the voice in the panel discards a pending TTS result", async () => {
  const film = mount();
  await film.tab("voiceover");
  await film.click("audio-asset-use-voice");
  await film.click("audio-generate");
  await film.click("audio-clear-voice");
  await film.finishGeneration();
  assert.equal(film.shot()?.voiceoverUrl, null);
});

test("a pending retry cannot overwrite a newer choice in the audio panel", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  let attempts = 0;
  const film = mount(() => ++attempts > 1);
  film.upload("first.wav");
  await film.finish("first.wav");
  assert.equal(attempts, 1);
  await film.tab("voiceover");
  await film.click("audio-asset-use-voice");
  await act(async () => {
    t.mock.timers.tick(400);
  });
  assert.equal(attempts, 2);
  assert.equal(film.shot()?.voiceoverName, "Library");
});

test("removing and re-adding the same shot drops its previous upload", async () => {
  const film = mount();
  film.upload("first.wav");
  await film.click("timeline-remove-shot");
  fireEvent.click(window.document.querySelector("[data-timeline-add-shot=toolbar]")!);
  fireEvent.click(window.document.querySelector('[data-film-option="a"]')!);
  fireEvent.click(window.document.querySelector("[data-film-confirm-add]")!);
  await film.finish("first.wav");
  assert.equal(film.shot(1)?.nodeId, "a");
  assert.equal(film.shot(1)?.voiceoverUrl, null);
});
