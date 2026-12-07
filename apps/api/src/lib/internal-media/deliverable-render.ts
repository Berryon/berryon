import type { DeliverableRender } from "@repo/shared/deliverable-render";
import sharp from "sharp";
import { assertPrintLogo, productAlphaBounds, shapeDeliverableText } from "../deliverable-inputs";
import { compositeLogo } from "../logo-composition";

type Box = [number, number, number, number];
// Fractional left, top, width and height on each unbranded, front-facing substrate (revision 1).
const printAreas = {
  "print-tote": [0.32, 0.41, 0.36, 0.29],
  "print-mug": [0.28, 0.39, 0.32, 0.24],
  "print-box": [0.27, 0.37, 0.46, 0.25],
} as const;

export async function renderDeliverable(base: Buffer, recipe: DeliverableRender, overlay?: Buffer) {
  const { width, height, template } = recipe;
  const options = { limitInputPixels: 64_000_000, failOn: "warning" as const };
  const layers: Parameters<ReturnType<typeof sharp>["composite"]>[0] = [];
  const pixels = (box: Readonly<Box>) => ({
    left: Math.round(box[0] * width),
    top: Math.round(box[1] * height),
    width: Math.round(box[2] * width),
    height: Math.round(box[3] * height),
  });
  const white = () => sharp({ create: { width, height, channels: 4, background: "#ffffff" } });
  const isHero = template === "cutout-white";
  async function background() {
    if (isHero) return white().png().toBuffer();
    const plate = sharp(base, options).autoOrient();
    if (template === "campaign") {
      // Carry the plate's color direction through to the mount, even if a provider
      // returned recognisable artwork. No plate detail can cross the original's edges.
      const palette = await plate
        .flatten({ background: "#fff" })
        .resize(2, 2, { fit: "fill" })
        .png()
        .toBuffer();
      return sharp(palette)
        .resize(width, height, { fit: "fill", kernel: "linear" })
        .png()
        .toBuffer();
    }
    return plate.resize(width, height, { fit: "cover" }).png().toBuffer();
  }
  const bg = await background();
  async function panel(left: number, top: number, w: number, h: number, color: string) {
    const input = await sharp({ create: { width: w, height: h, channels: 4, background: color } })
      .png()
      .toBuffer();
    layers.push({ input, left, top });
  }
  const needsText = ["product-claim", "campaign", "carousel"].includes(template);
  const rendered = needsText ? await shapeDeliverableText(recipe) : undefined;
  if (
    isHero ||
    template === "product-scene" ||
    template === "product-claim" ||
    template === "campaign" ||
    template.startsWith("print-")
  ) {
    const foreground = isHero ? base : overlay;
    if (!foreground) throw new Error("Missing protected foreground");
    if (template.startsWith("print-")) await assertPrintLogo(foreground);
    else if (isHero || template.startsWith("product-")) {
      const info = await sharp(foreground, options).metadata();
      if (!info.hasAlpha || (await sharp(foreground, options).stats()).isOpaque)
        throw new Error("Transparent foreground required");
    }
    const print = printAreas[template as keyof typeof printAreas];
    let box: Readonly<Box> = needsText ? [0.1, 0.07, 0.8, 0.56] : [0.1, 0.1, 0.8, 0.8];
    if (rendered?.sideBySide) box = [0.05, 0.08, 0.38, 0.84];
    if (print) box = print;
    if (template === "print-mug" && recipe.revision === "2") box = [0.37, 0.4, 0.22, 0.23];
    const bounds = pixels(box);
    if (print) {
      const region = await sharp(bg).extract(bounds).png().toBuffer();
      const mark = await sharp(foreground, options)
        .autoOrient()
        .resize(bounds.width, bounds.height, { fit: "contain", background: "#00000000" })
        .png()
        .toBuffer();
      const printed = await compositeLogo(region, mark, {
        anchor: "center",
        widthFraction: 1,
        marginFraction: 0,
      });
      layers.push({ input: printed.data, left: bounds.left, top: bounds.top });
    } else {
      let artwork = sharp(foreground, options).autoOrient();
      if (isHero) {
        const oriented = await artwork.png().toBuffer();
        // Keep even faint shadow pixels. Only fully transparent padding is disposable.
        artwork = sharp(oriented).extract(await productAlphaBounds(oriented, 1));
      }
      const source = await artwork
        .resize(bounds.width, bounds.height, { fit: "inside" })
        .png()
        .toBuffer({ resolveWithObject: true });
      const left = bounds.left + Math.floor((bounds.width - source.info.width) / 2);
      const top = bounds.top + Math.floor((bounds.height - source.info.height) / 2);
      if (template.startsWith("product-")) {
        const product = await productAlphaBounds(source.data);
        const sw = Math.max(1, Math.round(product.width * 0.84));
        const sh = Math.max(4, Math.round(height * 0.028));
        const shadow = await sharp(
          Buffer.from(
            `<svg width="${sw}" height="${sh}"><ellipse cx="50%" cy="50%" rx="44%" ry="24%" fill="black" opacity=".40"/></svg>`,
          ),
        )
          .blur(Math.max(0.5, sh / 9))
          .png()
          .toBuffer();
        layers.push({
          input: shadow,
          left: left + product.left + Math.floor((product.width - sw) / 2),
          top: top + product.top + product.height - Math.floor(sh / 2),
        });
      }
      if (template === "campaign") {
        const mat = Math.max(1, Math.round(Math.min(width, height) * 0.012));
        await panel(
          left - mat,
          top - mat,
          source.info.width + 2 * mat,
          source.info.height + 2 * mat,
          "#fff",
        );
      }
      layers.push({ input: source.data, left, top });
    }
  }
  if (rendered) {
    if (template === "carousel") {
      if (!recipe.color) throw new Error("Missing approved brand color");
      const pad = Math.max(1, Math.round(height * 0.025));
      const top = rendered.top - pad;
      const left = Math.round(width * 0.05);
      const bandHeight = rendered.inkHeight + 2 * pad;
      await panel(left, top, width - 2 * left, bandHeight, "#ffffff");
      await panel(left, top, Math.max(1, Math.round(width * 0.012)), bandHeight, recipe.color);
    } else if (template === "campaign") {
      if (rendered.sideBySide) {
        const start = Math.round(width * 0.48);
        await panel(start, 0, width - start, height, "#fff");
      } else {
        const start = Math.round(height * 0.67);
        await panel(0, start, width, height - start, "#fff");
      }
    } else {
      const box = pixels([0.05, 0.67, 0.9, 0.29]);
      await panel(box.left, box.top, box.width, box.height, "#ffffff");
    }
    layers.push({
      input: await rendered.image.png().toBuffer(),
      left: rendered.left,
      top: rendered.top,
    });
  }
  const result = await sharp(bg).composite(layers).png().toBuffer({ resolveWithObject: true });
  const final = await sharp(result.data).metadata();
  if (final.width !== width || final.height !== height)
    throw new Error("Unexpected final dimensions");
  return { ...result, mimeType: "image/png" as const };
}
