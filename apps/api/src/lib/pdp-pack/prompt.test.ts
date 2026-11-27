import type { PdpPackDefinition } from "@repo/shared";
import { describe, expect, it } from "vitest";
import { ceramicDripperPack } from "./ceramic-dripper";
import { buildPdpSlotPrompt, buildPdpSourcePrompt } from "./prompt";

const pack: PdpPackDefinition = ceramicDripperPack;
const slotWithCopy = pack.slots.find((slot) => slot.copyFields.length > 0);

describe("buildPdpSlotPrompt", () => {
  it("serializes the style lock into every slot", () => {
    const prompt = buildPdpSlotPrompt({ pack, slot: pack.slots[0] });
    expect(prompt).toContain("CAMPAIGN STYLE LOCK");
    expect(prompt).toContain(pack.styleLock.palette.background);
    expect(prompt).toContain(pack.styleLock.name);
  });

  it("carries product identity only when the source photo is attached", () => {
    const withReference = pack.slots.find((slot) => slot.reference === "source");
    expect(withReference).toBeDefined();
    const referenced = buildPdpSlotPrompt({ pack, slot: withReference! });
    expect(referenced).toContain("only source of product identity");

    const textOnly = { ...withReference!, reference: "none" as const };
    expect(buildPdpSlotPrompt({ pack, slot: textOnly })).not.toContain(
      "only source of product identity",
    );
  });

  it("always forbids model-rendered text", () => {
    for (const slot of pack.slots) {
      expect(buildPdpSlotPrompt({ pack, slot })).toContain("Do not render any text");
    }
  });

  it("includes the slot directive and a stable order", () => {
    const prompt = buildPdpSlotPrompt({ pack, slot: pack.slots[0] });
    expect(buildPdpSlotPrompt({ pack, slot: pack.slots[0] })).toBe(prompt);
    expect(prompt.indexOf("CAMPAIGN STYLE LOCK")).toBeLessThan(
      prompt.indexOf(pack.slots[0].promptFragment),
    );
  });

  it("keeps copy out of the image prompt", () => {
    expect(slotWithCopy).toBeDefined();
    const prompt = buildPdpSlotPrompt({ pack, slot: slotWithCopy! });
    for (const field of slotWithCopy!.copyFields) {
      expect(prompt).not.toContain(field.value);
    }
  });
});

describe("buildPdpSourcePrompt", () => {
  it("asks for a clean studio packshot with no text", () => {
    const prompt = buildPdpSourcePrompt(pack);
    expect(prompt).toContain(pack.product.name);
    expect(prompt).toContain("pure white seamless background");
    expect(prompt).toContain("No paper filter");
    expect(prompt).toContain("no text");
  });

  it("does not attach a reference image", () => {
    expect(buildPdpSourcePrompt(pack)).not.toContain("uploaded photo");
  });
});

describe("ceramicDripperPack", () => {
  it("is a five hero + seven detail set", () => {
    expect(pack.slots.filter((slot) => slot.aspect === "1:1")).toHaveLength(5);
    expect(pack.slots.filter((slot) => slot.aspect === "2:3")).toHaveLength(7);
  });

  it("backs every claim with a source", () => {
    const fields = pack.slots.flatMap((slot) => slot.copyFields);
    expect(fields.length).toBeGreaterThan(0);
    for (const field of fields) expect(field.evidence.trim().length).toBeGreaterThan(0);
  });
});
