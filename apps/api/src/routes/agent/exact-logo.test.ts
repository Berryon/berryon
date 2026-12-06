import { mediaKeyFromUrl } from "@repo/shared";
import { beforeEach, expect, it, vi } from "vitest";
import { composeExistingImage } from "../../lib/compose-existing-image";
import { loadLogoCompositions } from "../../lib/composition-provenance";
import { submitGenerationTask } from "../../lib/generation-task-service";
import { assertMediaResourceAccess } from "../../lib/media-resource-access";
import { createMockServices } from "../../test/mocks";
import { handleGenerateImage } from "./tool-handlers";

vi.mock("../../db", () => ({ db: {} }));
vi.mock("../../lib/compose-existing-image", () => ({ composeExistingImage: vi.fn() }));
vi.mock("../../lib/composition-provenance", () => ({ loadLogoCompositions: vi.fn() }));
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
function run(input: Record<string, unknown>, userMessage?: string) {
  return handleGenerateImage(
    { name: "generate_image", toolUseId: "call", input: { prompt: "Design a poster", ...input } },
    stream,
    {
      projectId: "project",
      userMessage,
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
  vi.mocked(loadLogoCompositions).mockResolvedValue([]);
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
  vi.mocked(loadLogoCompositions).mockResolvedValue([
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
  vi.mocked(loadLogoCompositions).mockResolvedValue([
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

it.each([
  [
    "Put the supplied mark on the sign",
    "The sign should carry our uploaded symbol",
    "Design a new mark for that sign",
  ],
  ["招牌上用我给的商标", "招牌要贴上附件里的原标", "给这块招牌设计一个新商标"],
])(
  "uses the placement parameters when a prompt discusses signage: %s",
  async (first, second, counter) => {
    const prompt = "An illuminated plaque for a wordmark studio, photographed at dusk.";
    for (const message of [first, second, counter]) {
      const placing = message !== counter;
      const result = await run({ prompt, ...(placing && { exactLogo }) }, message);
      expect(result.status).toBe("pending");
      const [{ request, metadata }] = vi.mocked(submitGenerationTask).mock.lastCall!;
      expect(metadata?.exactLogo).toEqual(placing ? saved : undefined);
      expect(request).toMatchObject({
        prompt: placing ? expect.stringContaining("Leave clear space") : prompt,
      });
    }
  },
);
