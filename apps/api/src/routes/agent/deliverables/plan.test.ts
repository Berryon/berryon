import { type DeliverableBindings, publicMediaAssets } from "@repo/shared";
import { expect, it, vi } from "vitest";
import { readR2Bytes } from "../../../lib/r2";
import type { DeliverableSkillRegistration } from "../deliverable-skills";
import { routeProductSkill } from "../skill-runtime";
import {
  fittingCopy,
  markFixture,
  multilineCopy,
  widePoint,
} from "./deliverable-fixtures.test-support";
import { pricePlan, verifyBindings } from "./plan";

type TestSlot = DeliverableSkillRegistration["slots"][number];
type TestInput = DeliverableSkillRegistration["inputs"][number];
const label = { en: "Test", "zh-CN": "测试" };
function illustration(key: string): TestInput {
  return { key, kind: "image", min: 1, max: 1, label, mediaTypes: ["image/png"] };
}
function text(key: string, count = 1): TestInput {
  return { key, kind: "text", min: count, max: count, label, maxLength: 10000 };
}
function panel(
  key: string,
  template: string,
  inputRoles: string[],
  width: number,
  height: number,
  count = 1,
): TestSlot {
  return {
    key,
    name: label,
    count,
    inputRoles,
    dependsOn: [],
    promptTemplate: "test",
    generation: {
      operation: "image_generate",
      model: "seedream-5-lite",
      imageSize: "2K",
      framing: "fixed",
      aspectRatio: "1:1",
    },
    composition: { template, revision: "1" },
    finalPixels: { width, height },
    plateReferences: template === "campaign" ? "source" : "none",
  };
}
function fixture(
  category: DeliverableSkillRegistration["category"],
  inputs: TestInput[],
  slots: TestSlot[],
): DeliverableSkillRegistration {
  return {
    id: `fixture-${category}`,
    category,
    inputs,
    slots,
    title: "Test",
    description: "Test",
    cover: { assetKey: "/test.png", alt: label },
    taskDraft: { revision: 1, template: label, placeholders: {} },
    samples: [],
    order: 0,
    recommended: false,
    instructions: "Test",
    references: {},
  };
}
const merch = fixture(
  "brand",
  [illustration("logo")],
  ["tote", "mug", "box"].map((key) => panel(key, `print-${key}`, ["logo"], 1600, 1600)),
);
const campaign = fixture(
  "campaign",
  [illustration("visual"), text("copy"), text("date")],
  [
    panel("poster", "campaign", ["visual", "copy", "date"], 1200, 1600),
    panel("banner", "campaign", ["visual", "copy", "date"], 1920, 1080),
    panel("story", "campaign", ["visual", "copy", "date"], 1080, 1920),
  ],
);
const carousel = fixture(
  "social",
  [
    text("topic"),
    text("points", 3),
    text("cta"),
    { key: "swatch", label, kind: "color", min: 1, max: 1 },
  ],
  [
    panel("cover", "carousel", ["topic", "swatch"], 1080, 1350),
    panel("content", "carousel", ["points.index", "swatch"], 1080, 1350, 3),
    panel("cta", "carousel", ["cta", "swatch"], 1080, 1350),
  ],
);

vi.mock("../../../db", () => ({ db: {} }));
vi.mock("../../../lib/r2", () => ({ readR2Bytes: vi.fn() }));
const resource = Object.values(publicMediaAssets).find(
  (asset) => asset.contentType === "image/png",
)!.url;
const image = { resource, mediaType: "image/png" };
async function quote(def: DeliverableSkillRegistration, roleBindings: DeliverableBindings) {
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
      const selected = { ...carousel, version: "fixture", snapshotVersion: 2 as const };
      expect(
        routeProductSkill({ message, selectedSkillId: selected.id, skills: [selected] }).kind,
      ).toBe(enabled === "false" ? "needs_choice" : "explicit");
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
