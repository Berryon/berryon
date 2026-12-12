import {
  type EditableLayer,
  type LayerRender,
  layerRenderSchema,
  roundedRectPath,
} from "@repo/shared/editable-layer";
import sharp from "sharp";
import { sanitizeServerSvgDocument } from "../nb3-svg-unpack";

function escapeXml(value: string): string {
  return value.replace(
    /[&<>"']/g,
    (character) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" })[character] ??
      character,
  );
}

function colorAttributes(color: string, attribute: string): string {
  const alpha = color.length === 9 ? Number.parseInt(color.slice(7), 16) / 255 : 1;
  return `${attribute}="${color.slice(0, 7)}" ${attribute}-opacity="${alpha}"`;
}

function vectorSvg(
  { width, height }: LayerRender,
  layer: Extract<EditableLayer, { kind: "vector" }>,
): Buffer {
  let definitions = "";
  let fill = colorAttributes(layer.color, "fill");
  if (layer.gradient) {
    const gradient = layer.gradient;
    const stops = gradient.stops
      .map(
        (stop) =>
          `<stop offset="${stop.offset}" ${colorAttributes(stop.color, "stop-color").replace("stop-color-opacity", "stop-opacity")}/>`,
      )
      .join("");
    if (gradient.kind === "radial") {
      definitions += `<radialGradient id="fill">${stops}</radialGradient>`;
    } else {
      const angle = (gradient.angle * Math.PI) / 180;
      const x = Math.sin(angle) / 2;
      const y = -Math.cos(angle) / 2;
      definitions += `<linearGradient id="fill" x1="${0.5 - x}" y1="${0.5 - y}" x2="${0.5 + x}" y2="${0.5 + y}">${stops}</linearGradient>`;
    }
    fill = 'fill="url(#fill)"';
  }
  let shadowAttribute = "";
  if (layer.shadow) {
    const shadow = layer.shadow;
    const radius = Math.abs(shadow.spread);
    const morphology = radius
      ? `<feMorphology in="SourceAlpha" operator="${shadow.spread < 0 ? "erode" : "dilate"}" radius="${radius}"/>`
      : "";
    const mask = shadow.inset
      ? '<feComposite in="SourceAlpha" in2="offset" operator="out" result="mask"/>'
      : '<feComposite in="offset" in2="SourceAlpha" operator="out" result="mask"/>';
    definitions += `<filter id="shadow" x="-100%" y="-100%" width="300%" height="300%">${morphology}<feGaussianBlur stdDeviation="${shadow.blur / 2}"/><feOffset dx="${shadow.x}" dy="${shadow.y}" result="offset"/>${mask}<feFlood ${colorAttributes(shadow.color, "flood-color").replace("flood-color-opacity", "flood-opacity")}/><feComposite in2="mask" operator="in" result="shadow"/><feMerge><feMergeNode in="${shadow.inset ? "SourceGraphic" : "shadow"}"/><feMergeNode in="${shadow.inset ? "shadow" : "SourceGraphic"}"/></feMerge></filter>`;
    shadowAttribute = 'filter="url(#shadow)"';
  }
  const border = Math.min(layer.borderWidth, width, height);
  const inset = border / 2;
  const shape = layer.borderRadiusCorners
    ? `path d="${roundedRectPath(width, height, layer.borderRadiusCorners, inset)}"`
    : `rect x="${inset}" y="${inset}" width="${width - border}" height="${height - border}" rx="${Math.max(0, layer.borderRadius - inset)}"`;
  return Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><defs>${definitions}</defs><${shape} ${fill} stroke-width="${border}" ${colorAttributes(layer.borderColor, "stroke")} ${shadowAttribute}/></svg>`,
  );
}

export async function renderLayerToPng(input: LayerRender, requireFullText = false) {
  const request = layerRenderSchema.parse(input);
  const { width, height, content } = request;
  if (content.kind === "vector") {
    return sharp(vectorSvg(request, content)).png().toBuffer({ resolveWithObject: true });
  }
  if (content.kind === "svg") {
    const sanitized = sanitizeServerSvgDocument(content.svgText);
    return sharp(Buffer.from(sanitized.svgText, "utf8"))
      .resize(width, height, { fit: "fill" })
      .png()
      .toBuffer({ resolveWithObject: true });
  }
  const canvas = sharp({ create: { width, height, channels: 4, background: "#00000000" } });
  if (!content.text.trim()) return canvas.png().toBuffer({ resolveWithObject: true });
  const text = content.uppercase ? content.text.toUpperCase() : content.text;
  // Bound text shaping before Pango allocates an intermediate image.
  const estimatedPixels =
    Array.from(text).length *
    content.fontSize *
    (content.fontSize + Math.max(0, content.letterSpacing)) *
    Math.max(1, content.lineHeight);
  if (estimatedPixels > 16_777_216) throw new Error("Text preview exceeds pixel limit");
  const alpha =
    content.color.length === 9
      ? Math.round((Number.parseInt(content.color.slice(7), 16) / 255) * 65535)
      : 65535;
  const markup = `<span foreground="${content.color.slice(0, 7)}" alpha="${alpha}" weight="${content.fontWeight}" style="${content.italic ? "italic" : "normal"}" underline="${content.underline ? "single" : "none"}" letter_spacing="${Math.round(content.letterSpacing * 1024)}">${escapeXml(text)}</span>`;
  const rendered = await sharp({
    limitInputPixels: 16_777_216,
    text: {
      text: markup,
      font: `${content.fontFamily.split(",")[0]!.replace(/["']/g, "")} ${content.fontSize}`,
      width,
      wrap: content.noWrap ? "none" : "word-char",
      align: content.textAlign,
      spacing: Math.round(content.fontSize * (content.lineHeight - 1)),
      rgba: true,
      dpi: 72,
    },
  })
    .png()
    .toBuffer({ resolveWithObject: true });
  if (requireFullText && (rendered.info.width > width || rendered.info.height > height))
    throw new Error("Approved text exceeds safe area");
  const cropWidth = Math.min(width, rendered.info.width);
  const cropHeight = Math.min(height, rendered.info.height);
  const bytes = await sharp(rendered.data)
    .extract({ left: 0, top: 0, width: cropWidth, height: cropHeight })
    .toBuffer();
  const align = (available: number, mode: string) =>
    mode === "center" ? Math.round(available / 2) : mode === "flex-end" ? available : 0;
  return canvas
    .composite([
      {
        input: bytes,
        left: align(width - cropWidth, content.alignX),
        top: align(height - cropHeight, content.alignY),
      },
    ])
    .png()
    .toBuffer({ resolveWithObject: true });
}
