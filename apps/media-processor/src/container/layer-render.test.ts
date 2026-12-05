import { layerRenderSchema } from "@repo/shared/editable-layer";
import sharp from "sharp";
import { expect, it } from "vitest";
import { parseMaterializeRequest } from "../contracts.js";
import { normalizeImageToPng } from "./image-processing.js";
import { renderLayerToPng } from "./layer-render.js";

it.each([
  { corners: [15, 15, 0, 0], alpha: [0, 0, 255, 255] },
  { corners: [0, 15, 15, 0], alpha: [255, 0, 0, 255] },
])("renders PNG corner opacity in CSS order for $corners", async ({ corners, alpha }) => {
  const input = layerRenderSchema.parse({
    width: 48,
    height: 32,
    content: {
      kind: "vector",
      borderRadius: 8,
      borderRadiusCorners: corners,
      borderColor: "#00FF00",
      borderWidth: 2,
      gradient: {
        kind: "linear",
        stops: [
          { offset: 0, color: "#FF0000" },
          { offset: 1, color: "#0000FF" },
        ],
      },
    },
  });
  const rendered = await renderLayerToPng(input);
  const { data, info } = await sharp(rendered.data).raw().toBuffer({ resolveWithObject: true });
  const pixel = (x: number, y: number) => {
    const index = (y * info.width + x) * info.channels;
    return data.subarray(index, index + info.channels);
  };
  const right = info.width - 1;
  const bottom = info.height - 1;
  expect([
    pixel(0, 0)[3],
    pixel(right, 0)[3],
    pixel(right, bottom)[3],
    pixel(0, bottom)[3],
  ]).toEqual(alpha);
  expect([...pixel(24, 0)]).toEqual([0, 255, 0, 255]);
  const [red, green, blue, opacity] = pixel(24, 16);
  expect(red).toBeGreaterThan(0);
  expect(blue).toBeGreaterThan(0);
  expect([green, opacity]).toEqual([0, 255]);
});

it("renders bounded editable previews, escapes text markup, and limits model input dimensions", async () => {
  const input = layerRenderSchema.parse({
    width: 48,
    height: 24,
    content: { kind: "vector", color: "#FF000080", borderRadius: 4 },
  });
  const rendered = await renderLayerToPng(input);
  expect(rendered.info).toMatchObject({ width: 48, height: 24 });
  const pixel = await sharp(rendered.data)
    .extract({ left: 24, top: 12, width: 1, height: 1 })
    .raw()
    .toBuffer();
  expect([...pixel]).toEqual([255, 0, 0, 128]);
  const text = layerRenderSchema.parse({
    width: 200,
    height: 50,
    content: {
      kind: "text",
      text: "<b>A & B</b>",
      fontFamily: "sans-serif",
      fontSize: 17.25,
      fontWeight: 400,
      color: "#000000",
      lineHeight: 1,
    },
  });
  expect((await renderLayerToPng(text)).info).toMatchObject({ width: 200, height: 50 });
  const multiline = layerRenderSchema.parse({
    ...text,
    width: 60,
    height: 40,
    content: { ...text.content, text: "A\nB", fontSize: 20 },
  });
  const secondLine = await sharp((await renderLayerToPng(multiline)).data)
    .extract({ left: 0, top: 30, width: 60, height: 2 })
    .ensureAlpha()
    .raw()
    .toBuffer();
  expect(secondLine.some((value, index) => index % 4 === 3 && value > 0)).toBe(true);
  const borderOnly = layerRenderSchema.parse({
    ...input,
    content: { kind: "vector", borderWidth: 2, borderColor: "#ECD099" },
  });
  const borderPixels = await sharp((await renderLayerToPng(borderOnly)).data)
    .raw()
    .toBuffer();
  expect([...borderPixels.subarray(0, 4)]).toEqual([236, 208, 153, 255]);
  const request = {
    taskId: "task",
    attemptId: "attempt",
    outputs: [{ mediaType: "image", index: 0, layerRender: input }],
  };
  expect(parseMaterializeRequest(request).outputs[0]).toHaveProperty("layerRender");
  expect(() =>
    parseMaterializeRequest({
      ...request,
      outputs: [{ ...request.outputs[0], sourceUrl: "https://fal.media/image.png" }],
    }),
  ).toThrow();
  expect(() => layerRenderSchema.parse({ ...input, width: 8192, height: 8192 })).toThrow();
  const source = await sharp({
    create: { width: 1200, height: 1500, channels: 3, background: "white" },
  })
    .png()
    .toBuffer();
  expect((await normalizeImageToPng(source, 800)).info).toMatchObject({ width: 640, height: 800 });
});
