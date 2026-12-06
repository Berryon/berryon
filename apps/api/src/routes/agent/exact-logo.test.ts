import { mediaKeyFromUrl } from "@repo/shared";
import { beforeEach, expect, it, vi } from "vitest";
import { composeExistingImage } from "../../lib/compose-existing-image";
import { loadImageCompositions } from "../../lib/composition-provenance";
import { submitGenerationTask } from "../../lib/generation-task-service";
import { assertMediaResourceAccess } from "../../lib/media-resource-access";
import { createMockServices } from "../../test/mocks";
import { describesLogoInArtwork, missingOriginalLogoPlacement } from "./exact-logo";
import { handleGenerateImage } from "./tool-handlers";

vi.mock("../../db", () => ({ db: {} }));
vi.mock("../../lib/compose-existing-image", () => ({ composeExistingImage: vi.fn() }));
vi.mock("../../lib/composition-provenance", () => ({ loadImageCompositions: vi.fn() }));
vi.mock("../../lib/media-resource-access", () => ({ assertMediaResourceAccess: vi.fn() }));
vi.mock("../../lib/generation-task-service", async () => ({
  GenerationTaskSubmissionError: (await import("../../lib/generation-task-service-helpers"))
    .GenerationTaskSubmissionError,
  submitGenerationTask: vi.fn(),
}));
const owner = "local-owner";
const logoUrl = "https://cdn.berryon.ai/assets/brand.png";
const baseUrl = "https://cdn.berryon.ai/assets/poster.png";
const finalUrl = "https://cdn.berryon.ai/generation-results/prior/ver/0";
const placement = { anchor: "bottom-right" as const, widthFraction: 0.2, marginFraction: 0.04 };
const exactLogo = { referenceId: "logo", ...placement };
const saved = { ...placement, logoUrl };
const stream = { writeSSE: vi.fn().mockResolvedValue(undefined) };
function run(input: Record<string, unknown>) {
  return handleGenerateImage(
    { name: "generate_image", toolUseId: "call", input: { prompt: "Design a poster", ...input } },
    stream,
    {
      projectId: "project",
      runId: "run",
      userId: owner,
      toolResultTexts: [],
      aiService: createMockServices().aiService,
      referenceCatalog: [
        ["logo", logoUrl],
        ["poster", finalUrl],
      ].map(([id, url]) => ({ id, url, label: id, source: "attached", currentTurn: true })),
    },
  );
}
beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(loadImageCompositions).mockResolvedValue([]);
  vi.mocked(submitGenerationTask).mockResolvedValue({ id: "task", status: "queued" } as Awaited<
    ReturnType<typeof submitGenerationTask>
  >);
});
it("submits one unbranded background with authorized placement reserved for final delivery", async () => {
  await run({ exactLogo, referenceIds: ["logo"] });
  expect(assertMediaResourceAccess).toHaveBeenCalledWith(owner, [logoUrl]);
  expect(submitGenerationTask).toHaveBeenCalledWith(
    expect.objectContaining({
      request: expect.objectContaining({
        referenceImages: undefined,
        numberOfImages: 1,
        prompt: expect.stringContaining("Do not draw a logo"),
      }),
      metadata: expect.objectContaining({ exactLogo: saved }),
    }),
    expect.anything(),
  );
  expect(stream.writeSSE.mock.calls.filter(([event]) => event.event === "action")).toHaveLength(1);
});
it("cleans unbound reference images without inheriting the sampled mark", async () => {
  vi.mocked(loadImageCompositions).mockResolvedValue([
    { key: mediaKeyFromUrl(finalUrl)!, baseKey: mediaKeyFromUrl(baseUrl)!, baseUrl, logo: saved },
  ]);
  await run({ referenceIds: ["poster"] });
  expect(submitGenerationTask).toHaveBeenCalledWith(
    expect.objectContaining({
      request: expect.objectContaining({ referenceImages: [baseUrl] }),
      metadata: expect.not.objectContaining({ exactLogo: expect.anything() }),
    }),
    expect.anything(),
  );
});
it("places onto an existing image without submitting a paid generation", async () => {
  vi.mocked(composeExistingImage).mockResolvedValue({
    id: "task",
    status: "succeeded",
    results: [],
  });
  await run({ exactLogo: { ...exactLogo, baseReferenceId: "poster" } });
  expect(composeExistingImage).toHaveBeenCalledWith(
    expect.objectContaining({ baseUrl: finalUrl, exactLogo: saved, userId: owner }),
  );
  expect(submitGenerationTask).not.toHaveBeenCalled();
});
it("moves the retained mark using only the artwork ID and new anchor", async () => {
  vi.mocked(loadImageCompositions).mockResolvedValue([
    { key: mediaKeyFromUrl(finalUrl)!, baseKey: mediaKeyFromUrl(baseUrl)!, baseUrl, logo: saved },
  ]);
  vi.mocked(composeExistingImage).mockResolvedValue({
    id: "moved",
    status: "succeeded",
    results: [],
  });
  await run({ exactLogo: { baseReferenceId: "poster", anchor: "top-left" } });
  expect(assertMediaResourceAccess).toHaveBeenCalledWith(owner, [logoUrl, finalUrl]);
  expect(composeExistingImage).toHaveBeenCalledWith(
    expect.objectContaining({
      baseUrl,
      exactLogo: { ...saved, anchor: "top-left" },
    }),
  );
  expect(submitGenerationTask).not.toHaveBeenCalled();
});

it("asks for the original when the selected artwork has no retained mark", async () => {
  expect(await run({ exactLogo: { baseReferenceId: "poster", anchor: "top-left" } })).toMatchObject(
    {
      status: "error",
      error: expect.stringContaining("no retained logo"),
    },
  );
  expect(composeExistingImage).not.toHaveBeenCalled();
  expect(submitGenerationTask).not.toHaveBeenCalled();
});
it.each(["logo", "poster"])(
  "rejects access denied to %s before any output or charge",
  async (denied) => {
    const deniedUrl = denied === "logo" ? logoUrl : finalUrl;
    vi.mocked(assertMediaResourceAccess).mockImplementationOnce(async (_owner, urls) => {
      if (urls.includes(deniedUrl)) throw new Error("access denied");
    });
    expect(await run({ exactLogo: { ...exactLogo, baseReferenceId: "poster" } })).toMatchObject({
      status: "error",
      error: "access denied",
    });
    expect(submitGenerationTask).not.toHaveBeenCalled();
    expect(composeExistingImage).not.toHaveBeenCalled();
  },
);

it("requires an original mark tool input and rejects a prompt that paints a second plaque", () => {
  const ctx = {
    userMessage: "Place the supplied logo in the corner",
    referenceCatalog: [
      { id: "logo", source: "attached", currentTurn: true, url: logoUrl, label: "brand" },
    ],
    userId: owner,
    projectId: "project",
    runId: "run",
    aiService: createMockServices().aiService,
    toolResultTexts: [],
  } as const;
  const context = { ...ctx, referenceCatalog: [...ctx.referenceCatalog], toolResultTexts: [] };
  expect(missingOriginalLogoPlacement("generate_image", {}, context)).toBe(true);
  expect(
    missingOriginalLogoPlacement(
      "generate_image",
      {},
      { ...context, userMessage: "Design a new logo" },
    ),
  ).toBe(false);
  expect(
    describesLogoInArtwork(
      { exactLogo, prompt: "Show a coffee cup. Put the wordmark on a cream plaque." },
      context,
    ),
  ).toBe(true);
  expect(
    describesLogoInArtwork(
      { exactLogo, prompt: "Show a coffee cup on a continuous green field. No logo." },
      context,
    ),
  ).toBe(false);
});

it("reserves space without sending the supplied title or price to the image provider", async () => {
  const blocks = [{ text: "春日特惠 ¥19", fontRole: "title", anchor: "top-right" }];
  await run({ exactText: { blocks } });
  const input = vi.mocked(submitGenerationTask).mock.calls[0]![0];
  expect(input.metadata?.exactText?.[0]).toMatchObject(blocks[0]!);
  if (input.type !== "image_generate") throw new Error("Expected image submission");
  expect(input.request.prompt).toContain("top-right");
  expect(input.request.prompt).not.toContain("春日特惠");
});

it("refuses inaccessible artwork and inline data before a text composition", async () => {
  const exactText = {
    blocks: [{ text: "¥29", fontRole: "price", anchor: "center" }],
    keepArtwork: true,
  };
  vi.mocked(assertMediaResourceAccess).mockRejectedValueOnce(new Error("inaccessible"));
  expect(await run({ baseReferenceId: "poster", exactText })).toMatchObject({
    status: "error",
    error: "inaccessible",
  });
  expect(await run({ baseReferenceId: "data:image/png;base64,AAAA", exactText })).toMatchObject({
    status: "error",
  });
  expect(composeExistingImage).not.toHaveBeenCalled();
  expect(submitGenerationTask).not.toHaveBeenCalled();
});
