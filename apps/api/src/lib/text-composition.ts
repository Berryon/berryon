import { exactTextSchema, type GenerationTaskMetadata, type TextBlock } from "@repo/shared";
import type { Font } from "fontkit";
import sharp from "sharp";
import { bundledFont } from "./deliverable-inputs";
import { compositeLogo } from "./logo-composition";

const sizeFraction = { title: 0.085, price: 0.07, body: 0.045 };
const words = new Intl.Segmenter("zh", { granularity: "word" });
const graphemes = new Intl.Segmenter("zh", { granularity: "grapheme" });
const overflow = "Text overflows its placement. Widen the block or select a smaller font role.";

function selectFace(text: string, bold: boolean) {
  const points = Array.from(text.replace(/[\r\n]/gu, ""), (char) => char.codePointAt(0)!);
  if (text.trim() && points.every((cp) => cp >= 32 && !(cp >= 127 && cp <= 159))) {
    for (const file of [
      bold ? "#fonts/NotoSansCJKsc-Bold.otf" : "#fonts/NotoSansCJKsc-Regular.otf",
      bold ? "dejavu-fonts-ttf/ttf/DejaVuSans-Bold.ttf" : "dejavu-fonts-ttf/ttf/DejaVuSans.ttf",
    ]) {
      const { face } = bundledFont(file);
      if (points.every((cp) => face.hasGlyphForCodePoint(cp))) return face;
    }
  }
  throw new Error("Use printable text supported by the bundled fonts.");
}

function wrapText(text: string, font: Font, maxUnits: number) {
  const lines: string[] = [];
  // Measure the shaped run so kerning and ligatures also participate in wrapping.
  const fits = (value: string) => font.layout(value).advanceWidth <= maxUnits;
  for (const paragraph of text.split(/\r\n|[\r\n]/u)) {
    let line = "";
    for (const { segment } of words.segment(paragraph)) {
      if (fits(line + segment)) {
        line += segment;
        continue;
      }
      if (line) lines.push(line);
      line = "";
      if (fits(segment)) {
        line = segment;
        continue;
      }
      for (const { segment: cluster } of graphemes.segment(segment)) {
        if (!fits(cluster)) throw new Error(overflow);
        if (line && !fits(line + cluster)) {
          lines.push(line);
          line = "";
        }
        line += cluster;
      }
    }
    lines.push(line);
  }
  return lines;
}

export async function renderTextBlock(width: number, height: number, block: TextBlock) {
  const margin = Math.round(Math.min(width, height) * 0.04);
  const boxWidth = Math.max(
    1,
    Math.min(width - 2 * margin, Math.round(width * block.maxWidthFraction)),
  );
  const size = Math.max(1, Math.round(Math.min(width, height) * sizeFraction[block.fontRole]));
  const face = selectFace(block.text, block.weight === "bold");
  const scale = size / face.unitsPerEm;
  const lines = wrapText(block.text, face, boxWidth / scale).map((line) => {
    const run = face.layout(line);
    const left = Math.min(0, run.bbox.minX);
    return { run, left, width: Math.max(run.advanceWidth, run.bbox.maxX) - left };
  });
  const step = face.unitsPerEm * block.lineHeight;
  // Include blank lines and glyph overhangs in the raster bounds before allocating it.
  const upper = Math.min(0, ...lines.map(({ run }, i) => i * step - run.bbox.maxY));
  const lower = Math.max(
    (lines.length - 1) * step,
    ...lines.map(({ run }, i) => i * step - run.bbox.minY),
  );
  const inkWidth = Math.max(1, Math.ceil(Math.max(...lines.map((line) => line.width)) * scale));
  const inkHeight = Math.max(1, Math.ceil((lower - upper) * scale));
  if (inkWidth > boxWidth || inkHeight > height - 2 * margin || inkWidth * inkHeight > 16_777_216)
    throw new Error(overflow);

  const centered = block.anchor === "center";
  const right = block.anchor.endsWith("right");
  const align = block.alignment ?? (centered ? "center" : right ? "right" : "left");
  const alignOffset = { left: 0, center: 0.5, right: 1 }[align];
  // Render only paths from checked-in or pinned font files. System font matching can
  // substitute missing-glyph boxes even when the shaper was given the correct font.
  const paths = lines.flatMap(({ run, left, width: lineWidth }, lineIndex) => {
    let x = (inkWidth / scale - lineWidth) * alignOffset - left;
    let y = upper - lineIndex * step;
    return run.glyphs.map((glyph, i) => {
      const pos = run.positions[i]!;
      const path = `<path transform="translate(${x + pos.xOffset} ${y + pos.yOffset})" d="${glyph.path.toSVG()}"/>`;
      x += pos.xAdvance;
      y += pos.yAdvance;
      return path;
    });
  });
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${inkWidth}" height="${inkHeight}"><g fill="${block.color}" transform="scale(${scale} ${-scale})">${paths.join("")}</g></svg>`;
  const boxLeft = centered ? (width - boxWidth) / 2 : right ? width - margin - boxWidth : margin;
  const left = Math.round(boxLeft + (boxWidth - inkWidth) * alignOffset);
  const top = centered
    ? Math.round((height - inkHeight) / 2)
    : block.anchor.startsWith("bottom")
      ? height - margin - inkHeight
      : margin;
  return { input: await sharp(Buffer.from(svg)).png().toBuffer(), left, top };
}

export async function compositeText(base: Buffer, blocks: TextBlock[]) {
  const artwork = sharp(base, { limitInputPixels: 64_000_000, failOn: "warning" }).autoOrient();
  const { width, height } = (await artwork.metadata()).autoOrient;
  const overlays = [];
  for (const block of exactTextSchema.parse(blocks))
    overlays.push(await renderTextBlock(width, height, block));
  const result = await artwork.composite(overlays).png().toBuffer({ resolveWithObject: true });
  return { ...result, mimeType: "image/png" as const };
}

export async function compositeArtwork(
  base: Buffer,
  blocks?: TextBlock[],
  logo?: {
    bytes: Buffer;
    placement: NonNullable<GenerationTaskMetadata["exactLogo"]>;
  },
) {
  const stamped = logo && (await compositeLogo(base, logo.bytes, logo.placement));
  if (blocks?.length) return compositeText(stamped?.data ?? base, blocks);
  if (stamped) return stamped;
  throw new Error("Choose text or a logo to compose.");
}
