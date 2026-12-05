import { type DeliverableBindings, publicMediaAssets } from "@repo/shared";
import { expect, it, vi } from "vitest";
import {
  fittingCopy,
  markFixture,
  multilineCopy,
  widePoint,
} from "../../../../../media-processor/src/container/deliverable-fixtures.test-support";
import { readR2Bytes } from "../../../lib/r2";
import merch from "../deliverable-skills/brand-merch-mockups.skill";
import campaign from "../deliverable-skills/launch-campaign-pack.skill";
import carousel from "../deliverable-skills/social-carousel-pack.skill";
import { routeProductSkill } from "../skill-runtime";
import { pricePlan, verifyBindings } from "./plan";

vi.mock("../../../db", () => ({ db: {} }));
vi.mock("../../../lib/r2", () => ({ readR2Bytes: vi.fn() }));
const resource = Object.values(publicMediaAssets).find(
  (asset) => asset.contentType === "image/png",
)!.url;
const image = { resource, mediaType: "image/png" };
async function quote(
  def: typeof campaign | typeof merch | typeof carousel,
  roleBindings: DeliverableBindings,
) {
  const version = "test";
  const snapshot = { ...def, version, snapshotVersion: 2 as const };
  const sizes = await verifyBindings("owner", snapshot, roleBindings);
  return pricePlan(snapshot, { skillId: def.id, version, direction: "", roleBindings }, sizes);
}

it("decodes the approved merch logo once per quote before pricing all three mockups", async () => {
  for (const kind of ["transparent", "faint", "speck"] as const) {
    vi.mocked(readR2Bytes).mockResolvedValue(await markFixture(kind));
    await expect(quote(merch, { logo: [image] })).rejects.toThrow("Invalid input role logo");
  }
  vi.mocked(readR2Bytes).mockRejectedValueOnce(
    Object.assign(new Error("Object missing"), { name: "NoSuchKey" }),
  );
  await expect(quote(merch, { logo: [image] })).rejects.toThrow("Missing input role logo");
  vi.mocked(readR2Bytes)
    .mockClear()
    .mockResolvedValue(await markFixture("visible"));
  await expect(quote(merch, { logo: [image] })).resolves.toHaveProperty("slots.length", 3);
  expect(readR2Bytes).toHaveBeenCalledTimes(1);
});

it("identifies the campaign format that runs out of space", { timeout: 60_000 }, async () => {
  const bindings = ([copy, date]: string[]) => ({ visual: [image], copy: [copy!], date: [date!] });
  await expect(quote(campaign, bindings(multilineCopy))).rejects.toThrow(/copy or date for banner/);
  await expect(quote(campaign, bindings(fittingCopy))).resolves.toHaveProperty("slots.length", 3);
});

it("reports the overflowing carousel point even when its recipe length is allowed", async () => {
  const bindings = {
    topic: ["A summer guide"],
    points: ["First", widePoint.replaceAll("W", "i"), "Third"],
    cta: ["收藏备用"],
    swatch: ["#122334"],
  };
  await expect(
    quote(carousel, { ...bindings, points: ["First", widePoint, "Third"] }),
  ).rejects.toThrow(/points\.2 for carousel/);
  await expect(quote(carousel, bindings)).resolves.toHaveProperty("slots.length", 5);
});

it.each(["false", "true"])(
  "requires an explicit pack selection with the feature set to %s",
  (enabled) => {
    vi.stubEnv("AGENT_DELIVERABLE_SKILLS_ENABLED", enabled);
    try {
      const skills = [{ ...carousel, version: "fixture", snapshotVersion: 2 as const }];
      for (const message of [
        "Design one card with three sections.",
        "做一张包含五个要点的社交海报",
      ]) {
        expect(routeProductSkill({ message, skills }).kind).toBe("none");
        expect(routeProductSkill({ message, skills, selectedSkillId: carousel.id }).kind).toBe(
          enabled === "true" ? "explicit" : "needs_choice",
        );
      }
    } finally {
      vi.unstubAllEnvs();
    }
  },
);
