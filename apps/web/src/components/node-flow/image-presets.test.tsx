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
    const open = (operation: "relight" | "storyboard" | "turnaround") => {
      cleanup();
      const ui = render(
        <I18nextProvider i18n={i18n}>
          <FlowImageEditDialog
            operation={operation}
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
      Object.defineProperties(image, {
        naturalWidth: { value: 600 },
        naturalHeight: { value: 800 },
      });
      fireEvent.load(image);
      const create = () =>
        ui.getByRole("button", { name: new RegExp(t.create) }) as HTMLButtonElement;
      async function submit(size: "1K" | "2K") {
        assert.match(create().textContent ?? "", size === "1K" ? /\$0\.043/ : /\$0\.063/);
        const count = requests.length;
        await act(async () => {
          fireEvent.click(create());
          fireEvent.click(create());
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
      return { ui, create, submit };
    };

    const relight = open("relight");
    fireEvent.click(relight.ui.getByRole("radio", { name: nodeFlow.light.above }));
    fireEvent.change(relight.ui.getByLabelText(t.temperature), { target: { value: "3100" } });
    const light = await relight.submit("1K");
    assert.ok(light.prompt.includes(t.above));
    assert.match(light.prompt, /3100/);
    fireEvent.change(relight.ui.getByPlaceholderText(t.example), { target: { value: "Amber" } });
    const custom = await relight.submit("1K");
    assert.match(custom.prompt, /\nAmber\n/);
    assert.doesNotMatch(custom.prompt, /3100/);

    const storyboard = open("storyboard");
    const area = storyboard.ui.getByRole("textbox") as HTMLTextAreaElement;
    assert.equal(area.value, "");
    assert.ok(!storyboard.ui.baseElement.textContent?.includes(t.storyboardPrompt.slice(0, 40)));
    const plain = await storyboard.submit("2K");
    assert.equal(plain.prompt, t.storyboardPrompt);
    assert.equal(plain.image.aspectRatio, "16:9");
    fireEvent.change(area, { target: { value: "  She opens the shop  " } });
    const grid = await storyboard.submit("2K");
    assert.ok(grid.prompt.startsWith(t.storyboardPrompt));
    assert.ok(grid.prompt.endsWith("She opens the shop"));

    const turnaround = open("turnaround");
    assert.ok(!turnaround.ui.baseElement.textContent?.includes(t.turnaroundPrompt.slice(0, 40)));
    const sheet = await turnaround.submit("2K");
    assert.equal(sheet.prompt, t.turnaroundPrompt);
    assert.equal(sheet.image.aspectRatio, "3:2");
  });
}

test("the menu splits an image once until the first split finishes", async () => {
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
  const openMenu = () =>
    fireEvent.keyDown(ui.getByRole("button", { name: en.selected.more }), { key: "Enter" });
  const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 0)));
  const item = (size: number) => ui.getByRole("menuitem", { name: `Split into ${size} × ${size}` });
  openMenu();
  fireEvent.click(item(3));
  assert.deepEqual(splits, [3]);
  await settle();
  openMenu();
  assert.equal(item(2).getAttribute("aria-disabled"), "true");
  fireEvent.click(item(2));
  assert.deepEqual(splits, [3]);
  await act(async () => release());
  assert.equal(item(2).getAttribute("aria-disabled"), null);
});
