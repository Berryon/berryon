import assert from "node:assert/strict";
import test, { after, afterEach } from "node:test";
import { quoteImageMicroUsd } from "@repo/shared";
import { installDomTestGlobals } from "@/lib/dom-test-setup";
import type { FlowImageToolRequest } from "@/lib/node-flow-image-operation";

const dom = installDomTestGlobals();
const { render, fireEvent, cleanup, act } = await import("@testing-library/react");
const { createInstance } = await import("i18next");
const { I18nextProvider } = await import("react-i18next");
const { nodeFlow: en } = await import("@/locales/en/node-flow");
const { nodeFlow: zh } = await import("@/locales/zh-CN/node-flow");
const { FlowImageEditDialog } = await import("./ai-image-edit-dialog");
const { NodeFlowImageMoreMenu } = await import("./image-more-menu");
afterEach(cleanup);
after(() => dom.restore());

const source = {
  nodeId: "ref",
  title: "Input",
  url: "https://img.berryon.ai/source.png",
  width: 600,
  height: 800,
};
for (const [lng, nodeFlow] of [
  ["en", en],
  ["zh-CN", zh],
] as const) {
  test(`${lng} preset prompts, controls, price and double submission guard`, async () => {
    const t = nodeFlow.aiEdit;
    const i18n = createInstance();
    await i18n.init({ lng, resources: { [lng]: { nodeFlow } } });
    const requests: FlowImageToolRequest[] = [];
    const ui = render(
      <I18nextProvider i18n={i18n}>
        <FlowImageEditDialog
          projectId={crypto.randomUUID()}
          source={source}
          disabled={false}
          onClose={() => {}}
          onSubmit={async (_, __, request) => {
            requests.push(request);
            return false;
          }}
        />
      </I18nextProvider>,
    );
    const image = ui.getByAltText(source.title);
    Object.defineProperties(image, { naturalWidth: { value: 600 }, naturalHeight: { value: 800 } });
    fireEvent.load(image);
    const choose = (name: string) => fireEvent.click(ui.getByText(name));
    async function submit(size: "1K" | "2K") {
      assert.ok(ui.getByText(size === "1K" ? /\$0\.04236/ : /\$0\.06252/));
      const count = requests.length;
      await act(async () => {
        choose(t.create);
        choose(t.create);
      });
      assert.equal(requests.length, count + 1);
      const request = requests[count];
      assert.equal(request.kind, "preset");
      assert.equal(
        request.approvedMicroUsd,
        quoteImageMicroUsd({ modelId: "nano-banana-3", imageSize: size, referenceImageCount: 1 })
          .microUsd,
      );
      assert.equal(request.input.imageData, source.url);
      assert.equal(request.input.image.imageSize, size);
      return request.input;
    }
    choose(t.angle);
    choose(t.left);
    fireEvent.change(ui.getByLabelText(t.distance), { target: { value: "135" } });
    const angle = await submit("1K");
    assert.match(angle.prompt, /-90°/);
    assert.match(angle.prompt, /135%/);
    choose(t.relight);
    choose(t.above);
    fireEvent.change(ui.getByLabelText(t.temperature), { target: { value: "3100" } });
    const light = await submit("1K");
    assert.ok(light.prompt.includes(t.above));
    assert.match(light.prompt, /3100/);
    fireEvent.change(ui.getByPlaceholderText(t.example), { target: { value: "Amber" } });
    const custom = await submit("1K");
    assert.match(custom.prompt, /\nAmber\n/);
    assert.doesNotMatch(custom.prompt, /3100/);
    choose(t.storyboard);
    const area = () => ui.getByRole("textbox") as HTMLTextAreaElement;
    assert.equal(area().value, t.storyboardPrompt);
    fireEvent.change(area(), { target: { value: "   " } });
    assert.equal((ui.getByText(t.create) as HTMLButtonElement).disabled, true);
    fireEvent.change(area(), { target: { value: "  Edited storyboard  " } });
    choose(t.turnaround);
    assert.equal(area().value, t.turnaroundPrompt);
    assert.equal((await submit("2K")).image.aspectRatio, "3:2");
    choose(t.storyboard);
    const grid = await submit("2K");
    assert.equal(grid.image.aspectRatio, "16:9");
    assert.equal(grid.prompt, "Edited storyboard");
  });
}

test("the direct nine-way split shares the menu's pending guard", async () => {
  const i18n = createInstance();
  await i18n.init({ lng: "en", resources: { en: { nodeFlow: en } } });
  const splits: number[] = [];
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const ui = render(
    <I18nextProvider i18n={i18n}>
      <NodeFlowImageMoreMenu
        source={source}
        disabled={false}
        onSplit={async (grid) => {
          splits.push(grid);
          await gate;
        }}
      />
    </I18nextProvider>,
  );
  const button = ui.getByLabelText(en.aiEdit.splitNine);
  fireEvent.click(button);
  fireEvent.click(button);
  assert.deepEqual(splits, [3]);
  assert.equal((ui.getByLabelText(en.imageTools.moreTitle) as HTMLButtonElement).disabled, true);
  await act(async () => release());
  assert.equal((button as HTMLButtonElement).disabled, false);
});
