import assert from "node:assert/strict";
import test, { after, afterEach } from "node:test";
import { createNodeFlowDocument, type NodeFlowDocument } from "@repo/shared";
import { useState } from "react";
import { installDomTestGlobals } from "@/lib/dom-test-setup";
import type { FilmAudioItem, FilmValues } from "@/lib/flow-agent-film-audio";
import type { FlowAgentFilmController } from "@/pages/node-flow/use-flow-agent-film";

const dom = installDomTestGlobals();
const { cleanup, fireEvent, render } = await import("@testing-library/react");
const { I18nextProvider } = await import("react-i18next");
const i18n = (await import("i18next")).createInstance();
const { nodeFlow } = await import("@/locales/zh-CN/node-flow");
const { canvas } = await import("@/locales/zh-CN/canvas");
const { createNodeFlowNode } = await import("@/lib/node-flow");
const { quoteFilmAudio } = await import("@/lib/flow-agent-film");
const { FlowAgentFilmCard } = await import("./flow-agent-film-card");
await i18n.init({
  lng: "zh-CN",
  defaultNS: "nodeFlow",
  resources: { "zh-CN": { nodeFlow, canvas } },
});
afterEach(cleanup);
after(() => dom.restore());

const film: NodeFlowDocument = {
  ...createNodeFlowDocument(),
  nodes: ["镜头1", "镜头2"].map((title, index) =>
    createNodeFlowNode(
      "video",
      { x: index * 600, y: 0 },
      {
        id: `s${index + 1}`,
        title,
        media: { id: `m${index}`, url: `https://cdn.test/${index}.mp4`, duration: 5 },
      },
    ),
  ),
};
const initial: FilmValues = {
  voice: { model: "minimax-speech-2.8", voiceId: "Calm_Woman", speed: 1 },
  lines: [
    { nodeId: "s1", text: "清晨六点，店里还很安静。" },
    { nodeId: "s2", text: "这一杯，只为你做。" },
  ],
  music: { description: "温暖的钢琴", durationSeconds: 15, instrumental: true },
  captions: true,
};
const quote = (values: FilmValues) => quoteFilmAudio(film, values, true);

function card(values: FilmValues = initial, overrides: Partial<FlowAgentFilmController> = {}) {
  const calls: string[] = [];
  let latest = values;
  function Harness() {
    const [current, setCurrent] = useState(values);
    latest = current;
    const controller = {
      proposal: { id: "p", values: current },
      total: quote(current),
      quote,
      problem: null,
      starting: false,
      held: false,
      waiting: false,
      job: null,
      activeItems: [],
      billingEnabled: true,
      availableMicroUsd: 1_000_000,
      edit: setCurrent,
      approve: async () => void calls.push("approve"),
      dismiss: () => calls.push("dismiss"),
      recharge: () => calls.push("recharge"),
      stop: async () => void calls.push("stop"),
      ...overrides,
    } as unknown as FlowAgentFilmController;
    return <FlowAgentFilmCard film={controller} document={film} disabled={false} ready />;
  }
  const view = render(
    <I18nextProvider i18n={i18n}>
      <Harness />
    </I18nextProvider>,
  );
  const line = (title: string) => view.getByRole("button", { name: new RegExp(`「${title}」`) });
  const field = () => view.getByRole("textbox") as HTMLTextAreaElement;
  const type = (value: string) => fireEvent.change(field(), { target: { value } });
  return { ...view, calls, line, field, type, values: () => latest };
}

test("the card shows each line, the voice by name and the exact price", () => {
  const { getByText, getByRole, calls } = card();
  assert.ok(getByText("待确认旁白和音乐"));
  assert.ok(getByText("清晨六点，店里还很安静。"));
  assert.ok(getByText("2.6s"));
  assert.ok(getByText("沉静女声"));
  assert.ok(getByText("改文字不收费"));
  assert.ok(getByText("试听"));
  fireEvent.click(getByRole("button", { name: "生成 $0.0777" }));
  assert.deepEqual(calls, ["approve"]);
});

test("the price follows the text while typing, Enter keeps it and Escape does not", () => {
  const { line, field, type, getByRole, values } = card();
  fireEvent.click(line("镜头2"));
  assert.equal(field().value, "这一杯，只为你做。");
  type("这一杯，只为你做，也只在今天早上六点做。");
  assert.ok(getByRole("button", { name: "生成 $0.0789" }));
  fireEvent.keyDown(field(), { key: "Escape" });
  assert.deepEqual(values().lines, initial.lines);
  assert.ok(getByRole("button", { name: "生成 $0.0777" }));
  assert.ok(window.document.activeElement === line("镜头2"));
  fireEvent.click(line("镜头2"));
  type("早安。");
  fireEvent.keyDown(field(), { key: "Enter" });
  assert.equal(values().lines[1].text, "早安。");
});

test("Enter and Escape belong to the input method while it composes", () => {
  const { line, field, type, values } = card();
  fireEvent.click(line("镜头1"));
  type("zao an");
  fireEvent.keyDown(field(), { key: "Enter", isComposing: true });
  fireEvent.keyDown(field(), { key: "Escape", keyCode: 229 });
  assert.equal(field().value, "zao an");
  assert.deepEqual(values().lines, initial.lines);
  fireEvent.blur(field());
  assert.equal(values().lines[0].text, "zao an");
});

test("clearing a line takes it out, and without lines only the music is left", () => {
  const { line, field, type, queryByText, getByText, getByRole, queryByRole, values } = card();
  fireEvent.click(line("镜头1"));
  type("  ");
  assert.ok(queryByText("镜头1"));
  fireEvent.keyDown(field(), { key: "Enter" });
  assert.equal(queryByText("镜头1"), null);
  fireEvent.click(line("镜头2"));
  type("");
  fireEvent.blur(field());
  assert.deepEqual(values().lines, []);
  assert.ok(getByText("待确认音乐"));
  assert.equal(queryByText("沉静女声"), null);
  assert.equal(queryByRole("switch"), null);
  assert.ok(getByRole("button", { name: "生成 $0.075" }));
});

test("music can be edited or left out, and captions can be switched off", () => {
  const { getByRole, field, type, values, queryByText } = card();
  fireEvent.click(getByRole("switch"));
  assert.equal(values().captions, false);
  fireEvent.click(getByRole("button", { name: "修改音乐描述" }));
  type("轻快的尤克里里");
  fireEvent.keyDown(field(), { key: "Enter" });
  assert.equal(values().music?.description, "轻快的尤克里里");
  fireEvent.click(getByRole("button", { name: "不要音乐" }));
  assert.equal(values().music, undefined);
  assert.ok(queryByText("待确认旁白"));
});

test("a short balance keeps the lines and offers a top-up instead", () => {
  const { getByText, getByRole, queryByRole, line, calls } = card(initial, {
    availableMicroUsd: 8_000,
  });
  assert.ok(line("镜头2"));
  assert.ok(!queryByRole("button", { name: /^生成 / }));
  assert.ok(getByText("还差 $0.07"));
  fireEvent.click(getByRole("button", { name: "充值并继续" }));
  assert.deepEqual(calls, ["recharge"]);
});

test("an unconfirmed start only offers the same request again", () => {
  const { getByRole, queryByRole, line } = card(initial, {
    held: true,
    waiting: true,
    problem: "unconfirmed",
    quote: () => null,
    total: null,
  });
  assert.ok(getByRole("alert"));
  assert.ok(getByRole("button", { name: "重试" }));
  assert.equal(queryByRole("button", { name: "暂不生成" }), null);
  assert.equal((line("镜头1") as HTMLButtonElement).disabled, true);
});

const item = (kind: "voice" | "music", state: FilmAudioItem["state"], index = 0) =>
  ({
    nodeId: `${kind}${index}`,
    clipId: null,
    kind,
    state,
    title: "",
    text: "",
    microUsd: 1,
  }) as FilmAudioItem;
const items = [
  item("voice", "done", 0),
  item("voice", "done", 1),
  item("voice", "done", 2),
  item("voice", "active", 3),
  item("music", "active"),
];

test("progress counts lines, music and the cut; only a server run may be left alone", () => {
  const page = card(initial, {
    job: { id: "p", items, total: 80_400, cutting: false, stopping: false },
  });
  assert.ok(page.getByText("正在做成片 3/6 共 $0.0804"));
  assert.ok(page.getByText("3/4 句"));
  assert.ok(page.getByText("等旁白完成"));
  assert.equal(page.queryByText("关掉页面也会继续，回来就能看到成片。"), null);
  fireEvent.click(page.getByRole("button", { name: "停止" }));
  assert.deepEqual(page.calls, ["stop"]);
  page.unmount();
  const server = card(initial, {
    activeItems: items,
    activeRun: { status: "active", reason: null, total: 80_400 } as never,
  });
  assert.ok(server.getByText("关掉页面也会继续，回来就能看到成片。"));
});
