import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { renderLayerToPng } from "./layer-render";

describe("internal-media layer-render", () => {
  it("renders vector shape layers with requested canvas dimensions", async () => {
    const rendered = await renderLayerToPng({
      width: 160,
      height: 80,
      content: {
        kind: "vector",
        color: "#224466",
        borderColor: "#ffffff",
        borderWidth: 2,
        borderRadius: 8,
      },
    });
    const meta = await sharp(rendered.data).metadata();
    expect(meta.format).toBe("png");
    expect(meta.width).toBe(160);
    expect(meta.height).toBe(80);
  });

  it("returns a transparent PNG canvas for empty text layers", async () => {
    const rendered = await renderLayerToPng({
      width: 120,
      height: 40,
      content: {
        kind: "text",
        text: "   ",
        fontFamily: "DejaVu Sans",
        fontSize: 16,
        fontWeight: 400,
        color: "#111111",
        textAlign: "left",
        alignX: "flex-start",
        alignY: "flex-start",
        lineHeight: 1.2,
        letterSpacing: 0,
        italic: false,
        underline: false,
        uppercase: false,
        noWrap: false,
      },
    });
    const meta = await sharp(rendered.data).metadata();
    expect(meta.format).toBe("png");
    expect(meta.width).toBe(120);
    expect(meta.height).toBe(40);
  });
});
