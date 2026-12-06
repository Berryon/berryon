import "./image-edit-target.test-setup";

import { mediaKeyFromUrl, publicMediaAssets } from "@repo/shared";
import { beforeEach, expect, it, vi } from "vitest";
import { composeExistingImage } from "../../lib/compose-existing-image";
import { loadLogoCompositions } from "../../lib/composition-provenance";
import { emitPreparedToolAction, prepareToolAction } from "./emit-action";
import { missingOriginalLogoPlacement } from "./exact-logo";
import { base, palette, photo, scene, style, submit } from "./image-edit-target.test-setup";
import { loadQuestionCanvasContext } from "./question-canvas-context";

vi.mock("../../lib/compose-existing-image", () => ({ composeExistingImage: vi.fn() }));
const cleanUrl = "https://cdn.berryon.ai/generation-prepared/clean-poster.png";
const logo = {
  logoUrl: publicMediaAssets["/background-remover/portrait-cutout.webp"]!.url,
  anchor: "bottom-left" as const,
  widthFraction: 0.14,
  marginFraction: 0.04,
};
beforeEach(() => {
  vi.mocked(loadLogoCompositions).mockResolvedValue([
    { key: mediaKeyFromUrl(scene)!, baseKey: mediaKeyFromUrl(cleanUrl)!, baseUrl: cleanUrl, logo },
  ]);
  vi.mocked(composeExistingImage)
    .mockReset()
    .mockResolvedValue({ id: "composed", status: "succeeded", results: [] });
});

function selected(message: string) {
  const ctx = base();
  ctx.userMessage = message;
  ctx.canvasContext!.selectedShapeIds = [photo.id];
  vi.mocked(loadQuestionCanvasContext).mockResolvedValue({
    canvasContext: ctx.canvasContext!,
    revision: 1,
  });
  return ctx;
}
async function dispatch(ctx: ReturnType<typeof selected>, input: Record<string, unknown>) {
  const tool = {
    name: "generate_image",
    toolUseId: "image",
    input: { prompt: "A blue cup on the original background.", aspectRatio: "1:1", ...input },
  };
  const prepared = await prepareToolAction(tool, ctx);
  if (!prepared.success) return prepared.status;
  return emitPreparedToolAction(prepared.action, { writeSSE: vi.fn() }, ctx);
}

it.each([
  "Use only the palette from the attached poster to create a new botanical illustration.",
  "只参考附件海报的配色，设计一张植物插画。",
])(
  "uses the attached branded poster as a sample for an independent commission: %s",
  async (message) => {
    const ctx = selected(message);
    ctx.canvasContext!.selectedShapeIds = [palette.id];
    ctx.referenceCatalog = [
      { id: "attached:poster", url: scene, source: "attached", currentTurn: true, label: "Poster" },
    ];
    expect(
      (
        await dispatch(ctx, {
          referenceIds: [palette.id],
          preserveReferenceId: palette.id,
          supersedesShapeIds: [palette.id],
        })
      ).status,
    ).toBe("pending");
    expect(submit).toHaveBeenCalledWith(
      expect.objectContaining({
        request: expect.objectContaining({
          referenceImages: [cleanUrl],
          prompt: expect.stringContaining("Add no new lettering."),
        }),
        metadata: {
          agent: { runId: "run", toolCallId: "image", toolName: "generate_image" },
          displayPrompt: "A blue cup on the original background.",
        },
      }),
      expect.anything(),
    );
    expect(composeExistingImage).not.toHaveBeenCalled();
  },
);

it.each([
  "把原标挪到左上角",
  "Move the logo to the top left",
  "Shift the existing wordmark to the upper left, keep the other pixels unchanged.",
])("requires an anchor before charging and composes a logo-only move for %s", async (message) => {
  const ctx = selected(message);
  expect(await dispatch(ctx, {})).toMatchObject({
    status: "error",
    errorCode: "MODEL_ORIGINAL_LOGO_REQUIRED",
  });
  expect(composeExistingImage).not.toHaveBeenCalled();
  expect((await dispatch(ctx, { exactLogo: { anchor: "top-left" } })).status).toBe("success");
  expect(composeExistingImage).toHaveBeenCalledWith(
    expect.objectContaining({ baseUrl: cleanUrl, exactLogo: { ...logo, anchor: "top-left" } }),
  );
  expect(submit).not.toHaveBeenCalled();
});

it.each([
  ["把图钉 1 的杯子改蓝，同时把海报原标移到右下", false],
  ["Move the logo to the bottom right and recolor the cup at pin 1 blue.", true],
])(
  "edits the pinned artwork and reapplies its mark at the new anchor: %s",
  async (message, alsoNamesBase) => {
    const ctx = selected(String(message));
    ctx.imagePins = {
      carried: false,
      pins: [
        {
          id: "cup",
          number: 1,
          image: { url: scene, shapeId: photo.id },
          x: 0.25,
          y: 0.5,
          note: "Color the cup blue",
          source: {
            resourceKey: mediaKeyFromUrl(scene)!,
            contentHash: "a".repeat(64),
            width: 800,
            height: 1000,
          },
        },
      ],
    };
    expect(
      (
        await dispatch(ctx, {
          referenceIds: [photo.id, palette.id],
          exactLogo: {
            anchor: "bottom-right",
            ...(alsoNamesBase ? { baseReferenceId: photo.id } : {}),
          },
        })
      ).status,
    ).toBe("pending");
    expect(submit).toHaveBeenCalledWith(
      expect.objectContaining({
        request: expect.objectContaining({
          referenceImages: [cleanUrl, style],
          prompt: expect.stringContaining("Color the cup blue"),
        }),
        metadata: expect.objectContaining({
          exactLogo: { ...logo, anchor: "bottom-right" },
          agentArtifact: expect.objectContaining({ editBaseUrl: scene }),
        }),
      }),
      expect.anything(),
    );
    expect(composeExistingImage).not.toHaveBeenCalled();
  },
);

it("uses the latest steering to change the artwork and keep the original placement", async () => {
  const ctx = selected("Move the logo to the top left");
  ctx.currentEditRequest = "Instead, change only the cup to blue.";
  expect((await dispatch(ctx, { referenceIds: [photo.id] })).status).toBe("pending");
  expect(submit).toHaveBeenCalledWith(
    expect.objectContaining({
      request: expect.objectContaining({ referenceImages: [cleanUrl] }),
      metadata: expect.objectContaining({ exactLogo: logo }),
    }),
    expect.anything(),
  );
  expect(composeExistingImage).not.toHaveBeenCalled();
  ctx.userMessage = "Change the cup to blue";
  ctx.currentEditRequest = "把原标挪到左上角";
  expect(await dispatch(ctx, {})).toMatchObject({ errorCode: "MODEL_ORIGINAL_LOGO_REQUIRED" });
  expect(submit).toHaveBeenCalledTimes(1);
});

it.each([
  "Move the cup next to the logo.",
  "Do not move the logo, darken the background.",
  "不要把原标移到左上角，把杯子改成蓝色。",
  "Create a new logo with a leaf.",
])("avoids requesting an overlay for %s", (message) => {
  expect(missingOriginalLogoPlacement("generate_image", {}, selected(message))).toBe(false);
});

it("asks about an unspecified additional change before stamping or generating", async () => {
  const ctx = selected("Move the logo to the top left and handle the other thing too.");
  expect((await dispatch(ctx, { exactLogo: { anchor: "top-left" } })).status).toBe("error");
  expect(composeExistingImage).not.toHaveBeenCalled();
  expect(submit).not.toHaveBeenCalled();
});

it("creates from a text-only palette without sampling the selected poster", async () => {
  const ctx = selected("Create a new botanical illustration using only a blue palette.");
  expect((await dispatch(ctx, {})).status).toBe("pending");
  expect(submit).toHaveBeenCalledWith(
    expect.objectContaining({
      request: expect.objectContaining({ referenceImages: undefined }),
      metadata: expect.not.objectContaining({ exactLogo: expect.anything() }),
    }),
    expect.anything(),
  );
});

it("honors a separate edit instruction supplied in a current pin note", async () => {
  const ctx = selected("Move the logo to the top left.");
  ctx.imagePins = {
    carried: false,
    pins: [
      {
        id: "pin",
        number: 1,
        image: { url: scene, shapeId: photo.id },
        x: 0.2,
        y: 0.6,
        note: "Please color the cup blue",
        source: {
          resourceKey: mediaKeyFromUrl(scene)!,
          contentHash: "a".repeat(64),
          width: 800,
          height: 1000,
        },
      },
    ],
  };
  expect(
    (await dispatch(ctx, { exactLogo: { anchor: "top-left" }, referenceIds: [photo.id] })).status,
  ).toBe("pending");
  expect(composeExistingImage).not.toHaveBeenCalled();
  expect(submit).toHaveBeenCalledWith(
    expect.objectContaining({
      request: expect.objectContaining({
        referenceImages: [cleanUrl],
        prompt: expect.stringContaining("Please color the cup blue"),
      }),
      metadata: expect.objectContaining({ exactLogo: { ...logo, anchor: "top-left" } }),
    }),
    expect.anything(),
  );
});

it("blocks the previous move when its tool arguments survive a steering change", async () => {
  const ctx = selected("Move the logo to the top left.");
  ctx.currentEditRequest = "Instead just recolor the cup.";
  expect(
    (await dispatch(ctx, { exactLogo: { anchor: "top-left", baseReferenceId: photo.id } })).status,
  ).toBe("error");
  expect(composeExistingImage).not.toHaveBeenCalled();
  expect(submit).not.toHaveBeenCalled();
});
