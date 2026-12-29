import assert from "node:assert/strict";
import test, { after, afterEach } from "node:test";
import { createNodeFlowDocument, flowNodeToken, type NodeFlowDocument } from "@repo/shared";
import { installDomTestGlobals } from "@/lib/dom-test-setup";
import type { FilmAudioItem } from "@/lib/flow-agent-film-audio";
import type { FilmRecord, FlowAgentFilmController } from "@/pages/node-flow/use-flow-agent-film";

const dom = installDomTestGlobals();
const { cleanup, fireEvent, render } = await import("@testing-library/react");
const { I18nextProvider } = await import("react-i18next");
const i18n = (await import("i18next")).createInstance();
const { nodeFlow } = await import("@/locales/zh-CN/node-flow");
const { canvas } = await import("@/locales/zh-CN/canvas");
const { createNodeFlowNode } = await import("@/lib/node-flow");
const { FlowAgentFilmChanges, FlowAgentFilmResult, matchFilmRecords } = await import(
  "./flow-agent-film-result"
);
await i18n.init({
  lng: "zh-CN",
  defaultNS: "nodeFlow",
  resources: { "zh-CN": { nodeFlow, canvas } },
});
afterEach(cleanup);
after(() => dom.restore());

const document: NodeFlowDocument = {
  ...createNodeFlowDocument(),
  nodes: [
    createNodeFlowNode(
      "video",
      { x: 0, y: 0 },
      { id: "clip", title: "拉花", media: { id: "m", url: "https://cdn.test/a.mp4" } },
    ),
    createNodeFlowNode("audio", { x: 0, y: 400 }, { id: "v1" }),
    createNodeFlowNode("audio", { x: 0, y: 800 }, { id: "v2" }),
  ],
};
const line = (nodeId: string, state: FilmAudioItem["state"]): FilmAudioItem => ({
  nodeId,
  clipId: "clip",
  kind: "voice",
  title: "拉花",
  text: "这一杯，只为你做。",
  microUsd: 1_200,
  state,
  uncharged: state === "failed",
});
const record = (extra: Partial<FilmRecord> = {}): FilmRecord => ({
  id: "r",
  key: "r",
  items: [line("v1", "done"), line("v2", "done")],
  summary: {
    seconds: 16,
    sourceSeconds: 20,
    clips: 4,
    voiceId: "Calm_Woman",
    lines: 4,
    music: "温暖的钢琴与刷鼓",
    hasMusic: true,
    ducked: true,
    musicVolume: 0.35,
    captions: true,
    overrun: [],
  },
  cost: 80_400,
  report: {
    type: "flow_run",
    nodes: ["v1", "v2"].map((nodeId) => ({ nodeId, title: "", result: "succeeded" })),
  },
  quiet: false,
  undone: false,
  ...extra,
});

function result(item: FilmRecord, overrides: Partial<FlowAgentFilmController> = {}) {
  const calls: string[] = [];
  const film = {
    records: [item],
    job: null,
    busy: false,
    billingEnabled: true,
    availableMicroUsd: 1_000_000,
    failedItems: ({ items }: FilmRecord) => items.filter(({ state }) => state !== "done"),
    canUndo: () => true,
    undo: () => calls.push("undo"),
    retry: async () => void calls.push("retry"),
    acceptFailure: () => calls.push("accept"),
    putInFilm: async () => void calls.push("place"),
    saveAgain: async () => void calls.push("save"),
    ...overrides,
  } as unknown as FlowAgentFilmController;
  const view = render(
    <I18nextProvider i18n={i18n}>
      <FlowAgentFilmResult
        record={item}
        film={film}
        document={document}
        latest
        disabled={false}
        onPlay={() => calls.push("play")}
        onSuggest={(prompt) => calls.push(prompt)}
        onAsk={(prompt) => calls.push(prompt)}
      />
    </I18nextProvider>,
  );
  return { ...view, calls };
}

test("the result states what is in the film, what it cost and what to do next", () => {
  const { getByText, getByRole, calls } = result(record());
  for (const text of [
    "成片 · 16.0 秒",
    "共 $0.0804",
    "4 个镜头，剪掉停顿",
    "20.0 → 16.0s",
    "沉静女声",
    "4 句",
    "温暖的钢琴与刷鼓",
    "说话时自动变轻",
    "已打开",
  ])
    assert.ok(getByText(text), text);
  fireEvent.click(getByRole("button", { name: "撤销这轮修改" }));
  fireEvent.click(getByRole("button", { name: "从头播放" }));
  for (const name of ["整体再快一点", "换个男声", "去掉字幕"])
    fireEvent.click(getByRole("button", { name }));
  assert.deepEqual(calls, ["undo", "play", "整体再快一点", "换个男声", "去掉字幕"]);
});

test("a voice longer than its clip gets one warning with the shot title", () => {
  const { summary } = record();
  const overrun = [{ nodeId: "clip", title: "镜头3", wholeClip: true }];
  const { getByRole, queryByRole, calls, unmount } = result(
    record({ summary: { ...summary, overrun } }),
  );
  assert.equal(getByRole("alert").textContent, "「镜头3」的旁白比画面长，结尾会被截断。");
  fireEvent.click(getByRole("button", { name: /把旁白改短/ }));
  fireEvent.click(getByRole("button", { name: /续写画面/ }));
  assert.equal(calls.length, 2);
  for (const message of calls) assert.ok(message.includes(flowNodeToken("clip", "镜头3")));
  assert.ok(queryByRole("alert"));
  unmount();
  const trimmed = result(
    record({ summary: { ...summary, overrun: [{ ...overrun[0], wholeClip: false }] } }),
  );
  assert.ok(trimmed.getByRole("alert"));
  assert.equal(trimmed.queryByRole("button", { name: /续写画面/ }), null);
});

test("a failed line says the film still works and retries only that line", () => {
  const failed = record({ items: [line("v1", "done"), line("v2", "failed")] });
  const { getByText, getByRole, queryByText, calls } = result(failed);
  assert.ok(getByText("成片先剪好了，「拉花」这句旁白没生成出来，字幕照常显示。"));
  assert.ok(getByText("未收费"));
  assert.equal(queryByText("成片 · 16.0 秒"), null);
  fireEvent.click(getByRole("button", { name: "重试 $0.0012" }));
  assert.deepEqual(calls, ["retry"]);
  cleanup();
  const poor = result(failed, { availableMicroUsd: 0 });
  fireEvent.click(poor.getByRole("button", { name: "充值并继续" }));
  assert.deepEqual(poor.calls, ["retry"]);
});

test("free edits are listed, and more than three become one row", () => {
  const show = (count: number) => {
    let undone = 0;
    const view = render(
      <I18nextProvider i18n={i18n}>
        <FlowAgentFilmChanges
          edit={{
            runId: "r",
            before: undefined,
            titles: { a: "镜头2" },
            changes: [
              { kind: "trim" as const, nodeId: "a", from: 4.5, to: 3 },
              { kind: "captionsOff" as const },
              { kind: "fade" as const },
              { kind: "order" as const },
            ].slice(0, count),
            from: 16,
            to: 14.5,
          }}
          onUndo={() => {
            undone += 1;
          }}
        />
      </I18nextProvider>,
    );
    return { ...view, undone: () => undone };
  };
  const one = show(1);
  assert.equal(one.getByRole("listitem").textContent, "镜头24.5s → 3.0s免费");
  fireEvent.click(one.getByRole("button", { name: "撤销这轮修改" }));
  assert.equal(one.undone(), 1);
  one.unmount();
  const three = show(3);
  assert.equal(three.getAllByRole("listitem").length, 3);
  assert.equal(three.getAllByRole("button").length, 1);
  three.unmount();
  assert.equal(show(4).getByRole("listitem").textContent, "改了 4 处16.0s → 14.5s免费");
});

test("each report finds its own result, even when the same audio was made twice", () => {
  const { report } = record();
  const first = record({ id: "first" });
  const second = record({ id: "second" });
  const reports = [
    { id: "m1", report },
    { id: "m2", report: structuredClone(report) },
  ];
  const matched = matchFilmRecords(reports, [first, second], document);
  assert.equal(matched.get("m1"), first);
  assert.equal(matched.get("m2"), second);
  const undone = { ...document, nodes: document.nodes.filter(({ type }) => type !== "audio") };
  assert.equal(matchFilmRecords([reports[0]], [first], undone).get("m1"), first);
  const reloaded = matchFilmRecords(reports, [], document);
  assert.deepEqual([...reloaded.keys()], ["m2"]);
  const images = { ...report, nodes: [{ nodeId: "clip", title: "", result: "failed" as const }] };
  assert.equal(matchFilmRecords([{ id: "m", report: images }], [first], document).size, 0);
});

test("audio that is ready but not placed or not saved can be recovered without paying", () => {
  const unplaced = result(record({ items: [line("v1", "done"), line("v2", "detached")] }));
  assert.match(unplaced.getByRole("alert").textContent ?? "", /「拉花」的旁白已生成/);
  fireEvent.click(unplaced.getByRole("button", { name: "放进成片" }));
  unplaced.unmount();
  const unsaved = result(record({ unsaved: true }));
  assert.ok(unsaved.getByText("成片 · 16.0 秒"));
  fireEvent.click(unsaved.getByRole("button", { name: "重试保存" }));
  assert.deepEqual([unplaced.calls, unsaved.calls], [["place"], ["save"]]);
});

test("a failed new take stays failed after a reload although the old sound is still there", () => {
  const recorded = {
    ...document,
    nodes: document.nodes.map((node) =>
      node.id === "v1" ? { ...node, media: { id: "old", url: "https://cdn.test/old.mp3" } } : node,
    ),
  };
  const report = {
    type: "flow_run" as const,
    nodes: [{ nodeId: "v1", title: "", result: "failed" as const }],
  };
  const state = (renewed: boolean) =>
    matchFilmRecords([{ id: "m", report }], [], recorded, () => renewed).get("m")?.items[0].state;
  assert.equal(state(false), "failed");
  assert.equal(state(true), "done");
});
