import assert from "node:assert/strict";
import test, { after, afterEach } from "node:test";
import { installDomTestGlobals } from "@/lib/dom-test-setup";
import { RELEASE_CAMPAIGNS } from "@/lib/release-campaign";

const dom = installDomTestGlobals();
const { cleanup, fireEvent, render } = await import("@testing-library/react");
const { StudioModelPopover } = await import("./studio-popovers");
const { STUDIO_IMAGE_MODELS, STUDIO_VIDEO_MODELS } = await import("./studio-models");

afterEach(cleanup);
after(() => dom.restore());

function badgedModelIds(kind: "video" | "image") {
  const view = render(
    <StudioModelPopover
      locale="zh-CN"
      kind={kind}
      videoModels={STUDIO_VIDEO_MODELS}
      imageModels={STUDIO_IMAGE_MODELS}
      activeVideoModel={STUDIO_VIDEO_MODELS[0]}
      activeImageModel={STUDIO_IMAGE_MODELS[0]}
      onSelectVideoModel={() => {}}
      onSelectImageModel={() => {}}
    />,
  );
  const trigger = view.container.querySelector("[data-studio-model-trigger]");
  assert.ok(trigger);
  fireEvent.click(trigger);
  const options = [...document.querySelectorAll("[data-studio-model-option]")];
  assert.equal(
    options.length,
    (kind === "video" ? STUDIO_VIDEO_MODELS : STUDIO_IMAGE_MODELS).length,
  );
  const badged = options
    .filter((option) => option.querySelector("[data-studio-model-new]")?.textContent === "NEW")
    .map((option) => option.getAttribute("data-studio-model-option"));
  cleanup();
  return new Set(badged);
}

test("Studio marks every model of an active launch and drops the mark when it expires", (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: 0 });
  for (const campaign of RELEASE_CAMPAIGNS) {
    const start = Date.parse(campaign.startedAt);
    const kind = STUDIO_VIDEO_MODELS.some((model) => model.id === campaign.modelId)
      ? "video"
      : "image";
    for (const [now, launched] of [
      [start - 1, false],
      [start, true],
      [start + campaign.activeDays * 86_400_000 - 1, true],
      [start + campaign.activeDays * 86_400_000, false],
    ] as const) {
      t.mock.timers.setTime(now);
      const badged = badgedModelIds(kind);
      for (const id of campaign.modelIds ?? [campaign.modelId]) {
        assert.equal(badged.has(id), launched, `${id} at ${new Date(now).toISOString()}`);
      }
    }
  }
});
