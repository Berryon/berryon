import assert from "node:assert/strict";
import test, { after, afterEach } from "node:test";
import { type NodeFlowImageEdit, quoteExpandMicroUsd } from "@repo/shared";
import type { PointerEvent } from "react";
import { installDomTestGlobals } from "@/lib/dom-test-setup";

const dom = installDomTestGlobals();
const { render, fireEvent, cleanup, act } = await import("@testing-library/react");
const { createInstance } = await import("i18next");
const { I18nextProvider } = await import("react-i18next");
const { nodeFlow } = await import("@/locales/en/node-flow");
const { FlowImageEditDialog, maskPoint } = await import("./ai-image-edit-dialog");
afterEach(cleanup);
after(() => dom.restore());

test("mask coordinates track the displayed image independent of zoom and clamp captured drags", () => {
  const point = (clientX: number, clientY: number) =>
    maskPoint({
      clientX,
      clientY,
      currentTarget: {
        getBoundingClientRect: () => ({ left: 100, top: 50, width: 400, height: 200 }),
      },
    } as PointerEvent<HTMLCanvasElement>);
  assert.deepEqual(point(200, 150), { x: 0.25, y: 0.5 });
  assert.deepEqual(point(20, 300), { x: 0, y: 1 });
});

test("outpaint freezes original pixels and the displayed approval once, preserving the draft when gated", async () => {
  const i18n = createInstance();
  await i18n.init({ lng: "en", resources: { en: { nodeFlow } } });
  const submitted: NodeFlowImageEdit[] = [];
  let release!: (inserted: boolean) => void;
  const gate = new Promise<boolean>((resolve) => {
    release = resolve;
  });
  let closed = false;
  const projectId = crypto.randomUUID();
  const source = {
    nodeId: "source",
    title: "Test",
    url: "https://img.berryon.ai/source.png",
    width: 1,
    height: 1,
  };
  const ui = render(
    <I18nextProvider i18n={i18n}>
      <FlowImageEditDialog
        source={source}
        projectId={projectId}
        disabled={false}
        onClose={() => {
          closed = true;
        }}
        onSubmit={async (_source, _title, request) => {
          assert.equal(request.kind, "image-edit");
          submitted.push(request);
          return gate;
        }}
      />
    </I18nextProvider>,
  );
  const image = ui.getByAltText("Test");
  Object.defineProperties(image, { naturalWidth: { value: 640 }, naturalHeight: { value: 400 } });
  fireEvent.load(image);
  fireEvent.click(ui.getByText(nodeFlow.aiEdit.expand));
  const input = ui.getByRole("textbox") as HTMLTextAreaElement;
  fireEvent.change(input, { target: { value: "  more sky  " } });
  const create = ui.getByText(nodeFlow.aiEdit.create);
  fireEvent.click(create);
  fireEvent.click(create);
  assert.deepEqual(submitted, [
    {
      kind: "image-edit",
      operation: "expand",
      approvedMicroUsd: quoteExpandMicroUsd({ targetWidth: 960, targetHeight: 600 }).microUsd,
      input: {
        projectId,
        imageData: source.url,
        sourceWidth: 640,
        sourceHeight: 400,
        targetWidth: 960,
        targetHeight: 600,
        offsetX: 160,
        offsetY: 100,
        prompt: "more sky",
      },
    },
  ]);
  await act(async () => release(false));
  assert.equal(closed, false);
  assert.equal(input.value, "  more sky  ");
  assert.equal((create as HTMLButtonElement).disabled, false);
});

test("multi-angle submits the selected low camera and distance with the displayed price", async () => {
  const i18n = createInstance();
  await i18n.init({ lng: "en", resources: { en: { nodeFlow } } });
  const projectId = crypto.randomUUID();
  const source = {
    nodeId: "source",
    title: "Scene",
    url: "https://img.berryon.ai/source.png",
    width: 640,
    height: 400,
  };
  const submitted: unknown[] = [];
  const ui = render(
    <I18nextProvider i18n={i18n}>
      <FlowImageEditDialog
        source={source}
        projectId={projectId}
        disabled={false}
        onClose={() => {}}
        onSubmit={async (_id, _title, request) => {
          submitted.push(request);
          return false;
        }}
      />
    </I18nextProvider>,
  );
  const image = ui.getByAltText("Scene");
  Object.defineProperties(image, { naturalWidth: { value: 640 }, naturalHeight: { value: 400 } });
  fireEvent.load(image);
  fireEvent.click(ui.getByText(nodeFlow.aiEdit.angle));
  assert.ok(ui.getByText("Qwen Image Edit 2511 Multiple Angles"));
  assert.ok(ui.getByText(/\$0\.042/));
  fireEvent.click(ui.getByText(nodeFlow.aiEdit.low));
  const vertical = ui.getByRole("slider", { name: nodeFlow.aiEdit.vertical }) as HTMLInputElement;
  assert.deepEqual([vertical.min, vertical.max, vertical.value], ["-30", "90", "-30"]);
  fireEvent.change(ui.getByRole("slider", { name: nodeFlow.aiEdit.horizontal }), {
    target: { value: "-90" },
  });
  fireEvent.change(ui.getByRole("slider", { name: nodeFlow.aiEdit.distance }), {
    target: { value: "50" },
  });
  await act(async () => {
    fireEvent.click(ui.getByText(nodeFlow.aiEdit.create));
  });
  assert.deepEqual(submitted, [
    {
      kind: "image-edit",
      operation: "angle",
      approvedMicroUsd: 42000,
      input: { projectId, imageData: source.url, horizontal: -90, vertical: -30, zoom: 10 },
    },
  ]);
});
