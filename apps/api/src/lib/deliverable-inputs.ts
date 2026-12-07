import { existsSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import type { DeliverableRender } from "@repo/shared/deliverable-render";
import { type Font, openSync } from "fontkit";
import sharp from "sharp";

export class DeliverableInputError extends Error {}
const requireModule = createRequire(import.meta.url);
const decode = { limitInputPixels: 64_000_000, failOn: "warning" as const };
const visibleAlpha = 32;
export async function assertPrintLogo(bytes: Buffer) {
  const message = "Invalid input role logo: Transparent PNG logo required with visible artwork";
  try {
    const mark = sharp(bytes, decode);
    const info = await mark.metadata();
    if (info.format !== "png" || !info.hasAlpha) throw new Error(message);
    const alpha = await mark.extractChannel("alpha").raw({ depth: "uchar" }).toBuffer();
    // Require 0.1% visible coverage at >= 12.5% opacity; a stray pixel is not a mark.
    let visible = 0;
    let transparent = false;
    for (const a of alpha) {
      if (a >= visibleAlpha) visible++;
      if (a < 255) transparent = true;
    }
    if (!transparent || visible < Math.max(4, Math.ceil(alpha.length / 1000)))
      throw new Error(message);
  } catch (cause) {
    throw new DeliverableInputError(message, { cause });
  }
}

export async function productAlphaBounds(source: Buffer, minimumAlpha = visibleAlpha) {
  const { data, info } = await sharp(source, decode)
    .extractChannel("alpha")
    .raw()
    .toBuffer({ resolveWithObject: true });
  let left = info.width,
    right = -1,
    top = info.height,
    bottom = 0;
  for (let y = 0; y < info.height; y++) {
    for (let x = 0; x < info.width; x++) {
      if (data[y * info.width + x]! < minimumAlpha) continue;
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = y + 1;
    }
  }
  if (right < left) throw new DeliverableInputError("Missing visible product");
  return { left, top, width: right - left + 1, height: bottom - top };
}

// Register the same font file with Pango on both hosts, including hosts without system CJK fonts.
// Provide a minimal empty Fontconfig config when unset so libvips/Pango does not scan all system
// font directories (which adds 15-45s on first text render) since every call passes explicit fontfile.
function ensureMinimalFontconfig(): void {
  if (process.env.FONTCONFIG_FILE) return;
  const confPath = path.join(os.tmpdir(), "berryon-minimal-fonts.conf");
  if (!existsSync(confPath)) {
    try {
      writeFileSync(
        confPath,
        '<?xml version="1.0"?><!DOCTYPE fontconfig SYSTEM "urn:fontconfig:fonts.dtd"><fontconfig></fontconfig>',
        "utf8",
      );
    } catch {
      return;
    }
  }
  process.env.FONTCONFIG_FILE = confPath;
}

const faces = new Map<string, Font>();
function deliverableFont(text: string) {
  ensureMinimalFontconfig();
  const file = requireModule.resolve(
    /\P{ASCII}/u.test(text)
      ? "@fontpkg/noto-sans-cjk-sc/NotoSansCJKsc-Bold.otf"
      : "dejavu-fonts-ttf/ttf/DejaVuSans-Bold.ttf",
  );
  let face = faces.get(file);
  if (!face) {
    const font = openSync(file);
    if (!("familyName" in font)) throw new Error("Expected a single deliverable font face");
    face = font;
    faces.set(file, face);
  }
  return { file, face };
}

function campaignFormat(width: number, height: number) {
  if (width === 1920 && height === 1080) return "banner";
  if (width === 1200 && height === 1600) return "poster";
  if (width === 1080 && height === 1920) return "story";
  return "campaign";
}

// Use the Pango raster measured here directly as the final text overlay.
export async function shapeDeliverableText(recipe: DeliverableRender, fields?: string[]) {
  const { width, height, template } = recipe;
  const format = template === "campaign" ? campaignFormat(width, height) : template;
  const safeWidth = Math.round(width * 0.84);
  const safeHeight = Math.round(height * 0.23);
  const bodySize = Math.max(12, Math.round(Math.min(width, height) * 0.044));
  const lineBudget = (size: number) =>
    Math.max(1, Math.floor(safeHeight / (size + Math.round(size * 0.18))));
  const text = recipe.text.join("\n");
  const { face, file } = deliverableFont(text);
  const family = face.familyName;
  for (const [index, value] of recipe.text.entries()) {
    if (
      !value.trim() ||
      Array.from(value).some((ch) => ch.trim() && !face.hasGlyphForCodePoint(ch.codePointAt(0)!)) ||
      Array.from(value).some((ch) => ch < " " && !["\n", "\r", "\t"].includes(ch))
    ) {
      throw new DeliverableInputError(
        `Invalid ${fields?.[index] ?? "approved text"} for ${format}: use printable text supported by ${family}`,
      );
    }
  }
  async function shape(value: string, size = bodySize, weight = "bold") {
    const spacing = Math.round(size * 0.18);
    const maxLines = lineBudget(size);
    if (value.length * size * size * 1.18 > 16_777_216) return;
    if (template !== "product-claim" && value.split(/\r\n|[\r\n\u2028\u2029]/u).length > maxLines)
      return;
    const escaped = value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    const options = {
      text: `<span foreground="#151515" weight="${weight}">${escaped}</span>`,
      font: `${family} ${size}`,
      fontfile: file,
      width: safeWidth,
      wrap: "word-char" as const,
      dpi: 72,
      rgba: true,
      spacing,
    };
    const image = sharp({ text: options, limitInputPixels: 16_777_216 });
    const info = await image.metadata();
    if (info.width > safeWidth || info.height > safeHeight) return;
    if (template === "product-claim")
      return { image, inkWidth: info.width, inkHeight: info.height };
    // One extra pixel between shaped lines grows the ink bounds by exactly (lines - 1).
    const probe = await sharp({
      text: { ...options, spacing: spacing + 1 },
      limitInputPixels: 16_777_216,
    }).metadata();
    if (probe.height - info.height + 1 > maxLines) return;
    return { image, inkWidth: info.width, inkHeight: info.height };
  }
  let failed = Math.max(0, recipe.text.length - 1);
  if (text.trim()) {
    // Keep the admission floor shared with quote validation. Short display copy can use
    // a larger face, while previously fitting multi-line copy keeps its measured fit.
    if (format === "poster" && recipe.revision === "2" && recipe.text.length === 2) {
      const date = await shape(recipe.text[1]!, Math.round(bodySize * 0.75), "normal");
      const gap = Math.round(bodySize * 0.4);
      if (date) {
        for (const scale of [1.8, 1.4, 1]) {
          const title = await shape(recipe.text[0]!, Math.round(bodySize * scale));
          if (!title) continue;
          const inkHeight = title.inkHeight + gap + date.inkHeight;
          if (inkHeight > safeHeight) continue;
          const inkWidth = Math.max(title.inkWidth, date.inkWidth);
          const image = sharp({
            create: { width: inkWidth, height: inkHeight, channels: 4, background: "#00000000" },
          }).composite([
            { input: await title.image.png().toBuffer(), left: 0, top: 0 },
            { input: await date.image.png().toBuffer(), left: 0, top: title.inkHeight + gap },
          ]);
          return {
            image,
            inkWidth,
            inkHeight,
            left: Math.round(width * 0.08),
            top: Math.round(height * 0.7),
            sideBySide: false,
          };
        }
      }
    }
    const sizes =
      template === "carousel" ? [bodySize * 2, Math.round(bodySize * 1.5), bodySize] : [bodySize];
    for (const size of sizes) {
      const shaped = await shape(text, size);
      if (shaped) {
        const sideBySide = format === "banner" && shaped.inkWidth <= Math.round(width * 0.42);
        const left = Math.round(width * (sideBySide ? 0.52 : 0.08));
        const top = sideBySide
          ? Math.round((height - shaped.inkHeight) / 2)
          : Math.round(height * 0.7);
        return { ...shaped, left, top, sideBySide };
      }
    }
    // Attribute combined overflow to the first field whose addition exhausts the panel.
    if (fields) {
      for (let i = 0; i < recipe.text.length - 1; i++) {
        if (!(await shape(recipe.text.slice(0, i + 1).join("\n")))) {
          failed = i;
          break;
        }
      }
    }
  }
  const affected = fields?.slice(0, failed + 1).join(" or ") ?? "approved text";
  throw new DeliverableInputError(
    `Shorten ${affected} for ${format} (${width}×${height}): safe area ${safeWidth}×${safeHeight}, maximum ${lineBudget(bodySize)} lines`,
  );
}
