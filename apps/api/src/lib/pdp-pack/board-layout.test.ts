import type { PdpPackSlot } from "@repo/shared";
import { describe, expect, it } from "vitest";
import { buildBoardDocument, copyItems, renderBoardHtml } from "./board-layout";
import { ceramicDripperPack } from "./ceramic-dripper";

const pack = ceramicDripperPack;

function resolveAll() {
  return new Map(
    pack.slots.map((slot) => [
      slot.id,
      { src: `slots/${slot.id}/c1.webp`, candidate: 1, score: 95 },
    ]),
  );
}

describe("copyItems", () => {
  it("maps declared keys to text kinds", () => {
    const slot = pack.slots.find((candidate) => candidate.id === "detail-material") as PdpPackSlot;
    expect(copyItems(slot).map((item) => item.kind)).toEqual(["headline", "spec", "spec", "spec"]);
  });

  it("keeps authored order", () => {
    const slot = pack.slots.find((candidate) => candidate.id === "detail-steps") as PdpPackSlot;
    expect(copyItems(slot).map((item) => item.text)).toEqual([
      "01 Rinse the filter",
      "02 Add 15 g medium grind",
      "03 Pour 250 ml at 92 °C",
    ]);
  });
});

describe("buildBoardDocument", () => {
  it("lays out one image node per slot plus a caption", () => {
    const doc = buildBoardDocument(pack, resolveAll());
    const images = doc.nodes.filter((node) => node.type === "image");
    expect(images).toHaveLength(pack.slots.length);
    for (const slot of pack.slots) {
      expect(doc.nodes.some((node) => node.id === `caption-${slot.id}`)).toBe(true);
    }
  });

  it("attaches an overlay only to slots that reserve a text zone", () => {
    const doc = buildBoardDocument(pack, resolveAll());
    for (const node of doc.nodes) {
      if (node.type !== "image") continue;
      const slot = pack.slots.find((candidate) => `image-${candidate.id}` === node.id);
      const shouldHaveOverlay = Boolean(slot && slot.textZone !== "none" && slot.copyFields.length);
      expect(Boolean(node.overlay)).toBe(shouldHaveOverlay);
      if (slot)
        expect(node.overlay?.zone).toBe(slot.textZone === "none" ? undefined : slot.textZone);
    }
  });

  it("centres both rows and keeps detail tiles portrait", () => {
    const doc = buildBoardDocument(pack, resolveAll());
    const images = doc.nodes.filter((node) => node.type === "image");
    const heroes = images.filter((node) => node.h === node.w);
    const details = images.filter((node) => node.h > node.w);
    expect(heroes).toHaveLength(5);
    expect(details).toHaveLength(7);
    for (const node of details) expect(node.w / node.h).toBeCloseTo(2 / 3, 2);

    const left = Math.min(...heroes.map((node) => node.x));
    const right = Math.max(...heroes.map((node) => node.x + node.w));
    expect(left).toBeCloseTo(doc.width - right, 0);
  });

  it("uses the style lock radius and palette", () => {
    const doc = buildBoardDocument(pack, resolveAll());
    const image = doc.nodes.find((node) => node.type === "image");
    expect(image?.radius).toBe(pack.styleLock.radius.imagePx);
    expect(doc.styleLock.palette.background).toBe(pack.styleLock.palette.background);
  });

  it("carries the QA score into the caption", () => {
    const doc = buildBoardDocument(pack, resolveAll());
    const caption = doc.nodes.find((node) => node.id === "caption-hero-packshot");
    expect(caption?.type === "text" && caption.text).toContain("95/100");
  });
});

describe("renderBoardHtml", () => {
  it("renders real, editable text layers instead of baked-in copy", () => {
    const html = renderBoardHtml(buildBoardDocument(pack, resolveAll()), null);
    expect(html).toContain('contenteditable="true"');
    expect(html).toContain("Even extraction, cup after cup");
    expect(html).toContain(pack.styleLock.palette.background);
  });

  it("inlines images when a data map is provided", () => {
    const doc = buildBoardDocument(pack, resolveAll());
    const inline = new Map([["slots/hero-packshot/c1.webp", "data:image/webp;base64,AAAA"]]);
    const html = renderBoardHtml(doc, inline);
    expect(html).toContain("data:image/webp;base64,AAAA");
  });

  it("escapes copy so a merchant value cannot inject markup", () => {
    const escapedPack = structuredClone(pack);
    const slot = escapedPack.slots.find((candidate) => candidate.id === "detail-benefit");
    if (slot?.copyFields[0]) slot.copyFields[0].value = "<script>alert(1)</script>";
    const html = renderBoardHtml(buildBoardDocument(escapedPack, resolveAll()), null);
    expect(html).not.toContain("<script>alert(1)</script>");
    expect(html).toContain("&lt;script&gt;");
  });
});
