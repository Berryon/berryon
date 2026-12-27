import assert from "node:assert/strict";
import test, { after } from "node:test";
import { installDomTestGlobals } from "@/lib/dom-test-setup";
import { NODE_FLOW_MUSIC_DEFAULTS, type NodeFlowTimelinePlan } from "@/lib/node-flow-timeline";

const dom = installDomTestGlobals();
const React = await import("react");
const { act, cleanup, fireEvent, render } = await import("@testing-library/react");
const { I18nextProvider } = await import("react-i18next");
const i18next = await import("i18next");
const { nodeFlow: nodeFlowEn } = await import("@/locales/en/node-flow");
const { nodeFlow: nodeFlowZh } = await import("@/locales/zh-CN/node-flow");
const { NodeFlowEditorHandoff } = await import("./editor-handoff");

const i18n = i18next.createInstance();
await i18n.init({
  lng: "en",
  fallbackLng: "en",
  defaultNS: "nodeFlow",
  resources: { en: { nodeFlow: nodeFlowEn } },
});

after(() => {
  cleanup();
  dom.restore();
});

function planFixture(): NodeFlowTimelinePlan {
  return {
    shots: [
      {
        nodeId: "a",
        title: "Shot",
        mediaUrl: "https://cdn.test/a.mp4",
        sourceDuration: 3,
        trimStart: 0,
        trimEnd: 3,
        duration: 3,
        status: "succeeded",
        narration: "",
        voiceoverUrl: null,
        voiceoverName: null,
        shotSize: null,
        dialogue: "",
      },
    ],
    transition: "cut",
    totalSeconds: 3,
    audio: { ...NODE_FLOW_MUSIC_DEFAULTS },
    exportQuality: "1080p",
  };
}

function mount(
  plan: NodeFlowTimelinePlan,
  onExport?: (format: unknown, p: unknown, s: unknown) => Promise<unknown>,
) {
  return render(
    React.createElement(
      I18nextProvider,
      { i18n },
      React.createElement(NodeFlowEditorHandoff, {
        plan,
        onExport: onExport as never,
      }),
    ),
  );
}

test("renders the two editor handoff buttons with localized labels", () => {
  const view = mount(planFixture());
  assert.ok(view.container.querySelector("[data-editor-handoff-fcpxml]"));
  assert.ok(view.container.querySelector("[data-editor-handoff-capcut]"));
  const text = view.container.textContent ?? "";
  assert.match(text, /Premiere/);
  assert.match(text, /CapCut/);
  cleanup();
});

test("clicking the xml export runs the sink and shows a download link", async () => {
  const calls: Array<{ format: unknown }> = [];
  const view = mount(planFixture(), async (format) => {
    calls.push({ format });
    return { fileName: "berryon-film-editor-fcpxml.zip", blob: new Blob(["zip"]) };
  });
  await act(async () => {
    fireEvent.click(view.container.querySelector("[data-editor-handoff-fcpxml]") as Element);
  });
  assert.deepEqual(calls, [{ format: "fcpxml" }]);
  assert.ok(view.container.querySelector("[data-editor-handoff-download]"));
  cleanup();
});

test("a failing sink surfaces the error message", async () => {
  const view = mount(planFixture(), async () => {
    throw new Error("boom");
  });
  await act(async () => {
    fireEvent.click(view.container.querySelector("[data-editor-handoff-capcut]") as Element);
  });
  assert.ok(view.container.querySelector("[data-editor-handoff-error]"));
  cleanup();
});

test("the new editor handoff keys exist in both locales", () => {
  const keys = ["title", "hint", "fcpxml", "capcut", "capcutHint", "preparing", "failed"] as const;
  for (const key of keys) {
    assert.ok(nodeFlowEn.timeline.editorHandoff[key], `en editorHandoff.${key}`);
    assert.ok(nodeFlowZh.timeline.editorHandoff[key], `zh-CN editorHandoff.${key}`);
  }
  const readmeKeys = [
    "title",
    "intro",
    "notes",
    "fade",
    "ducking",
    "musicLoop",
    "captionsDefaultStyle",
    "mediaList",
    "relink",
    "capcutExperimental",
    "capcutSuggestXml",
  ] as const;
  for (const key of readmeKeys) {
    assert.ok(nodeFlowEn.timeline.editorReadme[key], `en editorReadme.${key}`);
    assert.ok(nodeFlowZh.timeline.editorReadme[key], `zh-CN editorReadme.${key}`);
  }
});
