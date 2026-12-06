import "./image-edit-target.test-setup";
import { mediaKeyFromUrl, textBlockSchema } from "@repo/shared";
import { expect, it, vi } from "vitest";
import { composeExistingImage } from "../../lib/compose-existing-image";
import { loadImageCompositions } from "../../lib/composition-provenance";
import { emitPreparedToolAction, prepareToolAction } from "./emit-action";
import { resolveTextBlocks } from "./exact-text";
import { base, photo, scene, submit } from "./image-edit-target.test-setup";
import { loadQuestionCanvasContext } from "./question-canvas-context";

vi.mock("../../lib/compose-existing-image", () => ({ composeExistingImage: vi.fn() }));
const price = textBlockSchema.parse({ text: "¥19", anchor: "bottom-left", fontRole: "price" });
const title = textBlockSchema.parse({ text: "春日特惠", anchor: "top-left", fontRole: "title" });
it("replaces only the named block on the owned clean base through Agent dispatch", async () => {
  const ctx = base();
  ctx.userMessage = "Change the price on this image to ¥29";
  ctx.canvasContext!.selectedShapeIds = [photo.id];
  vi.mocked(loadQuestionCanvasContext).mockResolvedValue({
    canvasContext: ctx.canvasContext!,
    revision: 1,
  });
  const baseUrl = "https://cdn.berryon.ai/generation-results/example/composition-text/0";
  vi.mocked(loadImageCompositions).mockResolvedValueOnce([
    {
      key: mediaKeyFromUrl(scene)!,
      baseKey: mediaKeyFromUrl(baseUrl)!,
      baseUrl,
      text: [title, price],
    },
  ]);
  vi.mocked(composeExistingImage).mockResolvedValueOnce({
    id: "new",
    status: "succeeded",
    results: [],
  });
  const prepared = await prepareToolAction(
    {
      name: "generate_image",
      toolUseId: "call",
      input: {
        prompt: "Retain the poster.",
        baseReferenceId: photo.id,
        referenceIds: [photo.id],
        exactText: { replace: { from: "¥19", to: "¥29" } },
      },
    },
    ctx,
  );
  if (!prepared.success) throw new Error("Expected valid edit");
  expect((await emitPreparedToolAction(prepared.action, { writeSSE: vi.fn() }, ctx)).status).toBe(
    "success",
  );
  expect(loadImageCompositions).toHaveBeenCalledWith(
    ctx.userId,
    [mediaKeyFromUrl(scene)],
    ctx.projectId,
  );
  expect(composeExistingImage).toHaveBeenCalledWith(
    expect.objectContaining({
      baseUrl,
      metadata: expect.objectContaining({ exactText: [title, { ...price, text: "¥29" }] }),
    }),
  );
  expect(submit).not.toHaveBeenCalled();
});

it("rejects ambiguous replacements and copy that has no retained base spec", () => {
  const change = { replace: { from: "¥19", to: "¥29" } };
  expect(() => resolveTextBlocks(change, [price, price])).toThrow(/unique/);
  expect(() => resolveTextBlocks(change)).toThrow(/unique/);
});
