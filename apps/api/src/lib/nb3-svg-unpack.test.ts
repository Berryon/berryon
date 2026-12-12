import sharp from "sharp";
import { describe, expect, it, vi } from "vitest";
import { sanitizeServerSvgDocument, unpackNanoBanana3EditableSvg } from "./nb3-svg-unpack";

async function solidPngDataUri(
  width: number,
  height: number,
  rgba: { r: number; g: number; b: number; alpha: number },
) {
  const buf = await sharp({
    create: { width, height, channels: 4, background: rgba },
  })
    .png()
    .toBuffer();
  return { buf, uri: `data:image/png;base64,${buf.toString("base64")}` };
}

describe("sanitizeServerSvgDocument", () => {
  it("strips dangerous scripts, foreignObject, inline handlers, and external URLs while keeping internal refs and data images", async () => {
    const { uri } = await solidPngDataUri(4, 4, { r: 20, g: 30, b: 40, alpha: 1 });
    const raw = `<?xml version="1.0"?>
      <!-- comment -->
      <svg viewBox="0 0 800 600" onload="alert(1)">
        <script>alert("xss")</script>
        <foreignObject width="100" height="100"><div>bad</div></foreignObject>
        <image href="${uri}" x="0" y="0" width="800" height="600"/>
        <image id="ext" href="https://evil.test/track.png" x="0" y="0" width="10" height="10"/>
        <use href="#subject-bottle" onclick="steal()" />
        <rect x="10" y="10" width="50" height="50" fill="url(https://evil.test/g)" />
      </svg>`;

    const sanitized = sanitizeServerSvgDocument(raw);
    expect(sanitized.width).toBe(800);
    expect(sanitized.height).toBe(600);
    expect(sanitized.svgText).not.toContain("<script");
    expect(sanitized.svgText).not.toContain("<foreignObject");
    expect(sanitized.svgText).not.toContain("onload");
    expect(sanitized.svgText).not.toContain("onclick");
    expect(sanitized.svgText).not.toContain("https://evil.test");
    expect(sanitized.svgText).toContain(uri);
    expect(sanitized.svgText).toContain('href="#subject-bottle"');
  });
});

describe("unpackNanoBanana3EditableSvg", () => {
  it("unpacks a hybrid poster with defs transform, shadow filter skip, opaque subject cutout, bilingual text, and CTA vector/text layers", async () => {
    const { uri: bgUri } = await solidPngDataUri(64, 64, { r: 245, g: 238, b: 235, alpha: 1 });
    const { uri: subjectUri } = await solidPngDataUri(64, 64, { r: 190, g: 130, b: 120, alpha: 1 });

    // Simulated bria cutout result: transparent border with an opaque 32x32 centered subject
    const cutoutBuf = await sharp({
      create: { width: 64, height: 64, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
    })
      .composite([
        {
          input: await sharp({
            create: {
              width: 32,
              height: 32,
              channels: 4,
              background: { r: 190, g: 130, b: 120, alpha: 1 },
            },
          })
            .png()
            .toBuffer(),
          left: 16,
          top: 16,
        },
      ])
      .png()
      .toBuffer();

    const cutoutSubject = vi.fn(async () => cutoutBuf);

    const posterSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="1024" height="1024">
      <defs>
        <filter id="bottle-shadow"><feGaussianBlur stdDeviation="18"/></filter>
        <g id="subject-bottle" transform="translate(512, 815) scale(0.72) translate(-512, -896)">
          <image x="0" y="0" width="1024" height="1024" href="${subjectUri}"/>
        </g>
      </defs>
      <image id="layer-background" x="0" y="0" width="1024" height="1024" href="${bgUri}"/>
      <use id="layer-bottle-shadow" href="#subject-bottle" filter="url(#bottle-shadow)" opacity="0.34"/>
      <use id="layer-bottle" href="#subject-bottle"/>
      <g id="layer-editorial-typography">
        <text x="512" y="156" text-anchor="middle" font-family="'Cormorant Garamond', Georgia, serif" font-size="88" font-weight="400" fill="#362024">DEW, <tspan font-style="italic">distilled.</tspan></text>
        <text x="512" y="204" text-anchor="middle" font-family="'Noto Serif SC', serif" font-size="21" font-weight="400" fill="#6b4c51">修护精华 · 30 ml</text>
      </g>
      <g id="layer-cta-button">
        <rect x="424" y="928" width="176" height="42" rx="21" fill="#442b2f"></rect>
        <text x="512" y="954" text-anchor="middle" font-family="'Montserrat', sans-serif" font-size="13" font-weight="500" letter-spacing="4" fill="#fbf6f3">DISCOVER</text>
      </g>
    </svg>`;

    const result = await unpackNanoBanana3EditableSvg(posterSvg, { cutoutSubject });
    expect(result.canvasSize).toEqual({ width: 1024, height: 1024 });
    // Background + 1 cutout subject (shadow skipped) + 2 headings + CTA pill vector + CTA text = 6 layers
    expect(result.layers).toHaveLength(6);
    expect(cutoutSubject).toHaveBeenCalledTimes(1);

    const [bg, subject, title, subtitle, ctaBg, ctaText] = result.layers;
    expect(bg?.layerMetadata).toMatchObject({
      layerType: "background",
      layerIndex: 0,
      decompositionStrategy: "nb3-editable-svg",
    });
    expect(subject?.layerMetadata).toMatchObject({
      layerType: "subject",
      layerIndex: 1,
      name: "layer-bottle",
    });
    expect(subject?.width).toBe(32);
    expect(subject?.height).toBe(32);
    // Transformed 1024x1024 @ translate(512,815) scale(0.72) translate(-512,-896):
    // dstX = 143.36, dstW = 737.28; center 25%..75% -> layoutBounds.x ≈ 327.68, w ≈ 368.64
    expect(subject?.layerMetadata?.layoutBounds?.width).toBeCloseTo(737.28 * 0.5, 0);

    expect(title?.layerMetadata?.editable).toMatchObject({
      kind: "text",
      text: "DEW, distilled.",
      fontSize: 88,
      textAlign: "center",
    });
    // Centered heading keeps its center strictly on anchorX = 512
    const titleBounds = title?.layerMetadata?.layoutBounds;
    expect(titleBounds).toBeDefined();
    expect((titleBounds?.x ?? 0) + (titleBounds?.width ?? 0) / 2).toBeCloseTo(512, 1);

    expect(subtitle?.layerMetadata?.editable).toMatchObject({
      kind: "text",
      text: "修护精华 · 30 ml",
    });

    expect(ctaBg?.mimeType).toBe("image/svg+xml");
    expect(ctaBg?.layerMetadata?.editable).toMatchObject({ kind: "svg" });
    expect(ctaBg?.layerMetadata?.layoutBounds).toMatchObject({
      x: 424,
      y: 928,
      width: 176,
      height: 42,
    });

    expect(ctaText?.layerMetadata?.editable).toMatchObject({
      kind: "text",
      text: "DISCOVER",
      color: "#fbf6f3",
    });
  });

  it("unpacks pure vector + text SVG logos into grouped SVG vector layers and editable text", async () => {
    const logoSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="1024" height="1024">
      <g id="background"><rect x="0" y="0" width="1024" height="1024" fill="#F6EFE0"/></g>
      <g id="emblem-fox">
        <path d="M 312 300 L 710 300 L 574 582 Z" fill="#212232"/>
        <circle cx="648" cy="414" r="22" fill="#E5A93C"/>
      </g>
      <g id="wordmark-berry">
        <text x="520" y="778" text-anchor="middle" font-family="Montserrat, sans-serif" font-weight="800" font-size="124" fill="#212232">BERRY</text>
      </g>
    </svg>`;

    const result = await unpackNanoBanana3EditableSvg(logoSvg);
    expect(result.layers).toHaveLength(3);
    expect(result.layers[0]?.layerMetadata?.layerType).toBe("background");
    expect(result.layers[0]?.layerMetadata?.editable?.kind).toBe("svg");
    expect(result.layers[1]?.layerMetadata?.name).toBe("emblem-fox");
    expect(result.layers[1]?.layerMetadata?.editable?.kind).toBe("svg");
    expect(result.layers[1]?.layerMetadata?.layoutBounds).toEqual({
      x: 312,
      y: 300,
      width: 398,
      height: 282,
    });
    expect(result.layers[2]?.layerMetadata?.editable).toMatchObject({
      kind: "text",
      text: "BERRY",
      fontWeight: 800,
      fontSize: 124,
    });
  });
});
