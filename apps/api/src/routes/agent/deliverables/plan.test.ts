import { type DeliverableBindings, publicMediaAssets } from "@repo/shared";
import { expect, it, vi } from "vitest";
import { readR2Bytes } from "../../../lib/r2";
import merch from "../deliverable-skills/brand-merch-mockups.skill";
import campaign from "../deliverable-skills/launch-campaign-pack.skill";
import carousel from "../deliverable-skills/social-carousel-pack.skill";
import { routeProductSkill } from "../skill-runtime";
import {
  fittingCopy,
  markFixture,
  multilineCopy,
  widePoint,
} from "./deliverable-fixtures.test-support";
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

it("keeps all validated deliverables without a Cloud charge in self-host", async () => {
  vi.stubEnv("SELF_HOST_MODE", "true");
  try {
    vi.mocked(readR2Bytes).mockResolvedValue(await markFixture("visible"));
    const plan = await quote(merch, { logo: [image] });
    expect(plan.slots).toHaveLength(3);
    expect(plan.models).toHaveLength(3);
    expect(plan.breakdown).toEqual(plan.slots.map((slot) => ({ slotKey: slot.key, microUsd: 0 })));
    expect(plan.total).toBe(0);
    vi.mocked(readR2Bytes).mockResolvedValueOnce(await markFixture("transparent"));
    await expect(quote(merch, { logo: [image] })).rejects.toThrow("Invalid input role logo");
  } finally {
    vi.unstubAllEnvs();
  }
});

it("identifies the campaign format that runs out of space", async () => {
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

it.each([undefined, "true", "false"])(
  "routes only explicitly selected sets with the switch at %s",
  async (enabled) => {
    vi.stubEnv("AGENT_DELIVERABLE_SKILLS_ENABLED", enabled);
    try {
      const { getProductSkillCatalog } = await import("../skill-registry");
      const { AGENT_DELIVERABLE_SKILL_IDS } = await import("@repo/shared");
      const ids = getProductSkillCatalog().map((skill) => skill.id);
      const message = "Design one card with three sections.";
      expect(routeProductSkill({ message }).kind).toBe("none");
      expect(ids).toContain("photo-to-crayon");
      for (const selectedSkillId of AGENT_DELIVERABLE_SKILL_IDS) {
        expect(ids.includes(selectedSkillId)).toBe(enabled !== "false");
        expect(routeProductSkill({ message, selectedSkillId }).kind).toBe(
          enabled === "false" ? "needs_choice" : "explicit",
        );
      }
    } finally {
      vi.unstubAllEnvs();
    }
  },
);
