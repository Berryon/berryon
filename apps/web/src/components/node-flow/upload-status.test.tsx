import assert from "node:assert/strict";
import test, { after, afterEach } from "node:test";
import type { AssetUploadProgress } from "@/components/assets/asset-upload-guard";
import { installDomTestGlobals } from "@/lib/dom-test-setup";

const dom = installDomTestGlobals();
const { cleanup, fireEvent, render } = await import("@testing-library/react");
const { I18nextProvider } = await import("react-i18next");
const { nodeFlow: en } = await import("@/locales/en/node-flow");
const { nodeFlow: zh } = await import("@/locales/zh-CN/node-flow");
const { NodeFlowUploadStatus } = await import("./upload-status");

afterEach(cleanup);
after(() => dom.restore());

async function mount(progress: Partial<AssetUploadProgress>, lng: "en" | "zh-CN" = "en") {
  const i18n = (await import("i18next")).createInstance();
  await i18n.init({
    lng,
    defaultNS: "nodeFlow",
    resources: { en: { nodeFlow: en }, "zh-CN": { nodeFlow: zh } },
  });
  let cancels = 0;
  const element = (next: Partial<AssetUploadProgress>) => (
    <I18nextProvider i18n={i18n}>
      <NodeFlowUploadStatus
        progress={{
          completed: 1,
          total: 4,
          fraction: 0.456,
          fileName: "beach & sea.mp4",
          processing: false,
          ...next,
        }}
        onCancel={() => cancels++}
      />
    </I18nextProvider>
  );
  const { container, rerender } = render(element(progress));
  return {
    text: () => container.querySelector('[aria-hidden="true"]')?.textContent ?? "",
    announced: () => container.querySelector('[role="status"]')?.textContent,
    now: () => container.querySelector('[role="progressbar"]')?.getAttribute("aria-valuenow"),
    update: (next: Partial<AssetUploadProgress>) => rerender(element(next)),
    cancel: (label: string) =>
      fireEvent.click(container.querySelector(`button[aria-label="${label}"]`)!),
    cancels: () => cancels,
  };
}

test("the status shows the file, its place and the percent, and announces files only", async () => {
  const view = await mount({});
  assert.equal(view.text(), "beach & sea.mp42/445%");
  assert.equal(view.now(), "45");
  assert.equal(view.announced(), "Uploading 2 of 4: beach & sea.mp4");
  view.update({ fraction: 0.6 });
  assert.equal(view.announced(), "Uploading 2 of 4: beach & sea.mp4");
  assert.match(view.text(), /60%$/);
  view.cancel("Cancel upload");
  assert.equal(view.cancels(), 1);
});

test("a sent file says it is processing, and one file needs no count", async () => {
  const progress = { completed: 0, total: 1, fraction: 1, processing: true };
  const english = await mount(progress);
  assert.equal(english.text(), "beach & sea.mp4Processing");
  assert.equal(english.announced(), "Processing");
  cleanup();
  const chinese = await mount(progress, "zh-CN");
  assert.equal(chinese.text(), "beach & sea.mp4正在处理");
  chinese.cancel("取消上传");
  assert.equal(chinese.cancels(), 1);
});
