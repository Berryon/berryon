import sharp from "sharp";
import { beforeEach, expect, it, vi } from "vitest";
import { composeExistingImage } from "./compose-existing-image";
import { resolveOutputModerationFailure } from "./generation-output-moderation";
import { deleteFromR2, readR2Bytes, uploadToR2 } from "./r2";

const { findFirst, transaction } = vi.hoisted(() => ({ findFirst: vi.fn(), transaction: vi.fn() }));
vi.mock("../db", () => ({ db: { query: { generationTasks: { findFirst } }, transaction } }));
vi.mock("./generation-output-moderation", () => ({ resolveOutputModerationFailure: vi.fn() }));
vi.mock("./r2", () => ({ readR2Bytes: vi.fn(), uploadToR2: vi.fn(), deleteFromR2: vi.fn() }));
vi.mock("./media-resource-access", () => ({
  assertMediaResourceAccess: vi.fn(),
  mediaResourceKey: (url: string) => new URL(url).pathname.slice(1),
}));

const exactLogo = {
  anchor: "center" as const,
  marginFraction: 0,
  widthFraction: 0.5,
  logoUrl: "https://cdn.berryon.ai/assets/logo.png",
};
const input = {
  userId: "owner",
  projectId: "project",
  idempotencyKey: "place",
  request: {
    model: "nano-banana-2",
    prompt: "Poster",
    numberOfImages: 1,
    aspectRatio: "1:1",
    imageSize: "1K",
  },
  metadata: { exactLogo },
  exactLogo,
  baseUrl: "https://cdn.berryon.ai/generation-prepared/original/first-logo/0",
} satisfies Parameters<typeof composeExistingImage>[0];

beforeEach(async () => {
  vi.resetAllMocks();
  const png = (background: string) =>
    sharp({ create: { width: 32, height: 32, channels: 3, background } })
      .png()
      .toBuffer();
  vi.mocked(readR2Bytes)
    .mockResolvedValueOnce(await png("white"))
    .mockResolvedValueOnce(await png("black"));
  vi.mocked(uploadToR2).mockImplementation(async ({ key, data }) => ({
    key,
    url: `https://cdn.berryon.ai/${key}`,
    size: data.length,
  }));
});

it("withholds every write when review of a moved mark is unavailable", async () => {
  vi.mocked(resolveOutputModerationFailure).mockResolvedValue({
    errorCode: "GENERATION_OUTPUT_MODERATION_UNAVAILABLE",
    errorMessage: "Try again",
  });
  await expect(composeExistingImage(input)).rejects.toMatchObject({ status: 503 });
  expect(uploadToR2).not.toHaveBeenCalled();
  expect(transaction).not.toHaveBeenCalled();
});

it("retains the exact reviewed base from an old temporary key and discards only the losing placement's copies", async () => {
  findFirst
    .mockResolvedValueOnce(undefined)
    .mockResolvedValueOnce({ id: "winner", status: "succeeded" });
  vi.mocked(resolveOutputModerationFailure).mockResolvedValue(null);
  transaction.mockResolvedValue(undefined);
  await expect(composeExistingImage(input)).resolves.toMatchObject({ id: "winner" });
  const uploads = vi.mocked(uploadToR2).mock.calls.map(([object]) => object);
  const [base, final] = uploads;
  expect(base!.key).toMatch(/^generation-results\/[^/]+\/composition-logo\/0$/);
  expect(final!.key).toBe(base!.key.replace("composition-logo/", "composition/"));
  expect(
    vi.mocked(resolveOutputModerationFailure).mock.calls[0]?.[0].map((image) => image.imageData),
  ).toEqual([base!.data, final!.data]);
  expect(vi.mocked(deleteFromR2).mock.calls.map(([key]) => key)).toEqual([base!.key, final!.key]);
});
