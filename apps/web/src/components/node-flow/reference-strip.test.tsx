import assert from "node:assert/strict";
import test, { after, afterEach } from "node:test";
import { installDomTestGlobals } from "@/lib/dom-test-setup";
import type { NodeFlowReference } from "@/lib/node-flow-references";

const dom = installDomTestGlobals();
const { cleanup, render, fireEvent } = await import("@testing-library/react");
const { I18nextProvider } = await import("react-i18next");
const i18n = (await import("i18next")).createInstance();
const { NodeFlowReferenceStrip } = await import("./reference-strip");
await i18n.init({ lng: "en", resources: {} });

afterEach(cleanup);
after(() => dom.restore());

test("text references do not render thumbnail tiles and leave only the single add button", () => {
  const references: NodeFlowReference[] = [
    {
      edgeId: "edge-text-1",
      nodeId: "text-1",
      type: "text",
      title: "Script",
      media: null,
      text: "Hero shot in golden hour",
      number: 1,
    },
  ];
  let added = 0;
  const { container } = render(
    <I18nextProvider i18n={i18n}>
      <NodeFlowReferenceStrip
        references={references}
        disabled={false}
        onAdd={() => {
          added += 1;
        }}
        onRemove={() => {}}
        onReorder={() => {}}
      />
    </I18nextProvider>,
  );

  assert.equal(container.querySelectorAll(".nf-reference-strip-item").length, 0);
  assert.equal(container.querySelectorAll(".nf-reference-strip-control").length, 1);
  assert.equal(container.querySelectorAll("button").length, 1);

  fireEvent.click(container.querySelector(".nf-reference-strip-control")!);
  assert.equal(added, 1);
});

test("video, audio, and pending image references render typed placeholders with remove buttons and no extra add icon", () => {
  const references: NodeFlowReference[] = [
    {
      edgeId: "edge-video-1",
      nodeId: "video-1",
      type: "video",
      title: "Motion Clip",
      media: { id: "vid-1", url: "https://img.berryon.ai/clip.mp4", duration: 4 },
      number: 1,
    },
    {
      edgeId: "edge-audio-1",
      nodeId: "audio-1",
      type: "audio",
      title: "Voiceover",
      media: { id: "aud-1", url: "https://img.berryon.ai/voice.mp3", duration: 5 },
      number: 1,
    },
    {
      edgeId: "edge-image-pending",
      nodeId: "image-1",
      type: "image",
      title: "Pending Frame",
      media: null,
      number: 1,
    },
  ];
  const removed: string[] = [];
  const { container } = render(
    <I18nextProvider i18n={i18n}>
      <NodeFlowReferenceStrip
        references={references}
        disabled={false}
        onAdd={() => {}}
        onRemove={(edgeId) => removed.push(edgeId)}
        onReorder={() => {}}
      />
    </I18nextProvider>,
  );

  assert.equal(container.querySelectorAll(".nf-reference-strip-item").length, 3);
  assert.equal(container.querySelectorAll(".nf-reference-strip-control").length, 1);
  assert.ok(container.querySelector('[data-reference-type="video"]'));
  assert.ok(container.querySelector('[data-reference-type="audio"]'));
  assert.ok(container.querySelector('[data-reference-type="image"]'));

  const addButtonSvg = container.querySelector(".nf-reference-strip-control svg")?.innerHTML;
  assert.ok(addButtonSvg);
  for (const placeholderSvg of container.querySelectorAll(".nf-reference-strip-placeholder svg")) {
    assert.notEqual(placeholderSvg.innerHTML, addButtonSvg);
  }

  const removeButtons = container.querySelectorAll<HTMLButtonElement>(".nf-reference-strip-remove");
  assert.equal(removeButtons.length, 3);
  for (const button of removeButtons) {
    assert.equal(button.disabled, false);
    fireEvent.click(button);
  }
  assert.deepEqual(removed, ["edge-video-1", "edge-audio-1", "edge-image-pending"]);
});
