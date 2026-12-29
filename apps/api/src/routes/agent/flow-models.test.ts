import { afterEach, describe, expect, it, vi } from "vitest";
import { describeFlowModels } from "./flow-models";

afterEach(() => vi.unstubAllEnvs());

describe("describeFlowModels", () => {
  it.each(["image", "video"] as const)(
    "prices every %s model with exact ids and limits",
    (type) => {
      const models = describeFlowModels(type);
      expect(models.length).toBeGreaterThan(5);
      expect(new Set(models.map((model) => model.id)).size).toBe(models.length);
      for (const model of models) {
        expect(model.aspectRatios.length).toBeGreaterThan(0);
        expect(model.fromUsd, model.id).toBeGreaterThan(0);
      }
    },
  );

  it("offers vertical formats on models that take custom dimensions", () => {
    const flare = describeFlowModels("image").find((model) => model.id === "gpt-image-2.5-flare");
    expect(flare?.aspectRatios).toContain("9:16");
  });

  it("omits prices on self-host", () => {
    vi.stubEnv("SELF_HOST_MODE", "true");
    expect(describeFlowModels("image").every((model) => !("fromUsd" in model))).toBe(true);
  });
});

it("offers the models available to the desktop run, regardless of later settings changes", async () => {
  vi.stubEnv("DESKTOP_MODE", "true");
  vi.stubEnv("SELF_HOST_MODE", "true");
  const { withDesktopRoute } = await import("../../lib/desktop-cloud-session");
  const cloud = withDesktopRoute({ aiSource: "cloud", accountId: "a" }, () =>
    describeFlowModels("image"),
  );
  const personal = (fal: boolean, apimart: boolean) =>
    withDesktopRoute({ aiSource: "byok", accountId: null, mediaProviders: { fal, apimart } }, () =>
      describeFlowModels("image"),
    );
  expect(cloud.length).toBeGreaterThan(5);
  expect(personal(false, false)).toHaveLength(0);
  expect(personal(true, false).length).toBeGreaterThan(0);
  expect(personal(false, true).length).toBeGreaterThan(0);
  expect(personal(true, false).length).toBeLessThan(cloud.length);
});

it("only advertises ratios the Flow Agent can set directly", () => {
  const pix = describeFlowModels("video").find((m) => m.id === "pixverse-v7");
  expect(pix?.aspectRatios).toContain("16:9");
  expect(pix?.aspectRatios).not.toContain("auto");
  expect(pix).not.toHaveProperty("referenceAspectRatios");
});
