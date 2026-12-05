import type { DeliverableRender } from "@repo/shared/deliverable-render";
import { layerRenderSchema } from "@repo/shared/editable-layer";
import sharp from "sharp";
import { expect, it } from "vitest";
import {
  fittingCopy,
  markFixture,
  multilineCopy,
  widePoint,
} from "./deliverable-fixtures.test-support.js";
import { renderDeliverable } from "./deliverable-render.js";
import { renderLayerToPng } from "./layer-render.js";

it("keeps protected artwork and white corners at the registered export size", async () => {
  const source = await sharp(
    Buffer.from(
      '<svg width="60" height="40"><rect x="10" y="5" width="40" height="30" fill="#fd2307"/></svg>',
    ),
  )
    .png()
    .toBuffer();
  const recipe = {
    template: "cutout-white" as const,
    revision: "1" as const,
    width: 320,
    height: 320,
    text: [],
  };
  const hero = await renderDeliverable(source, recipe);
  const base = await sharp({
    create: { width: 320, height: 320, channels: 3, background: "#5670aa" },
  })
    .png()
    .toBuffer();
  const pixel = async (bytes: Buffer, x: number, y: number) => [
    ...(await sharp(bytes)
      .removeAlpha()
      .extract({ left: x, top: y, width: 1, height: 1 })
      .raw()
      .toBuffer()),
  ];
  expect(hero.info).toMatchObject({ width: 320, height: 320 });
  expect(await pixel(hero.data, 0, 0)).toEqual([255, 255, 255]);
  expect(await pixel(hero.data, 160, 160)).toEqual([253, 35, 7]);
  const scene = await renderDeliverable(base, { ...recipe, template: "product-scene" }, source);
  expect(await pixel(scene.data, 160, 160)).toEqual([253, 35, 7]);
  for (const [template, left, top, width, height] of [
    ["print-tote", 102, 131, 115, 93],
    ["print-mug", 90, 125, 102, 77],
    ["print-box", 86, 118, 147, 80],
  ] as const) {
    const print = await renderDeliverable(base, { ...recipe, template }, source);
    const mark = await sharp(source)
      .resize(width, height, { fit: "contain", background: "#00000000" })
      .png()
      .toBuffer();
    const expected = await sharp(base)
      .composite([{ input: mark, left, top }])
      .removeAlpha()
      .raw()
      .toBuffer();
    expect((await sharp(print.data).removeAlpha().raw().toBuffer()).equals(expected)).toBe(true);
    expect(await pixel(print.data, 5, 5)).toEqual([86, 112, 170]);
    await expect(renderDeliverable(base, { ...recipe, template }, base)).rejects.toThrow(
      "Transparent",
    );
  }
});
it("fails a clipped text layer before materialization", async () => {
  const layer = layerRenderSchema.parse({
    width: 100,
    height: 20,
    content: {
      kind: "text",
      fontSize: 22,
      text: "An approved phrase must fit in the export",
      fontFamily: "sans-serif",
      fontWeight: 400,
      color: "#000000",
      lineHeight: 1,
    },
  });
  await expect(renderLayerToPng(layer, true)).rejects.toThrow("safe area");
});

it("requires visible artwork in the print overlay's decoded alpha", async () => {
  const recipe: DeliverableRender = {
    template: "print-mug",
    revision: "1",
    width: 320,
    height: 320,
    text: [],
  };
  const base = await markFixture("visible");
  for (const kind of ["transparent", "faint", "speck"] as const) {
    await expect(renderDeliverable(base, recipe, await markFixture(kind))).rejects.toThrow(
      "input role logo",
    );
  }
  await expect(renderDeliverable(base, recipe, base)).resolves.toHaveProperty("data");
});

it("fits approved English and Chinese text in the actual campaign and carousel panels", {
  timeout: 60_000,
}, async () => {
  const base = await markFixture("visible");
  for (const [width, height] of [
    [1200, 1600],
    [1920, 1080],
    [1080, 1920],
  ]) {
    const recipe = {
      template: "campaign",
      revision: "1",
      width,
      height,
      text: fittingCopy,
    } as const;
    await expect(renderDeliverable(base, recipe, base)).resolves.toHaveProperty("data");
    const render = renderDeliverable(base, { ...recipe, text: multilineCopy }, base);
    if (width === 1920) await expect(render).rejects.toThrow("banner");
    else await expect(render).resolves.toHaveProperty("data");
  }
  const carousel: DeliverableRender = {
    template: "carousel",
    revision: "1",
    width: 1080,
    height: 1350,
    text: [widePoint.replaceAll("W", "i")],
    color: "#112233",
  };
  await expect(renderDeliverable(base, carousel)).resolves.toHaveProperty("data");
  await expect(renderDeliverable(base, { ...carousel, text: [widePoint] })).rejects.toThrow(
    "carousel",
  );
});

it("puts the contact shadow directly under the visible, off-center product", async () => {
  const base = await sharp({ create: { width: 100, height: 100, channels: 3, background: "#fff" } })
    .png()
    .toBuffer();
  // The 80px cutout is already at its destination size, with 40px of transparent padding below.
  const cutout = await sharp(
    Buffer.from(
      '<svg width="80" height="80"><rect x="4" y="20" width="20" height="20" fill="red"/></svg>',
    ),
  )
    .png()
    .toBuffer();
  const { data } = await renderDeliverable(
    base,
    { template: "product-scene", revision: "1", width: 100, height: 100, text: [] },
    cutout,
  );
  const pixel = async (x: number, y: number) =>
    Array.from(
      await sharp(data)
        .extract({ left: x, top: y, width: 1, height: 1 })
        .removeAlpha()
        .raw()
        .toBuffer(),
    );
  expect(await pixel(24, 49)).toEqual([255, 0, 0]);
  expect((await pixel(24, 50))[0]).toBeLessThan(235);
  expect(await pixel(50, 89)).toEqual([255, 255, 255]);
});

it("centers the complete alpha extent, including the label and faint pedestal edge", async () => {
  // A 100×60 foreground offset against the right edge of a much larger transparent input.
  const input = await sharp(
    Buffer.from(
      '<svg width="200" height="200"><rect x="100" y="120" width="99" height="60" fill="#42518b"/><rect x="120" y="130" width="16" height="8" fill="gold"/><rect x="199" y="120" width="1" height="60" fill="black" opacity=".04"/></svg>',
    ),
  )
    .png()
    .toBuffer();
  const recipe: DeliverableRender = {
    template: "cutout-white",
    revision: "1",
    width: 250,
    height: 250,
    text: [],
  };
  const hero = await renderDeliverable(input, recipe);
  const product = await sharp(input)
    .extract({ left: 100, top: 120, width: 100, height: 60 })
    .resize(200, 120)
    .png()
    .toBuffer();
  const expected = await sharp({
    create: { width: 250, height: 250, channels: 4, background: "#fff" },
  })
    .composite([{ input: product, left: 25, top: 65 }])
    .raw()
    .toBuffer();
  expect((await sharp(hero.data).raw().toBuffer()).equals(expected)).toBe(true);
});

it.each([
  [1200, 1600, 241, 112, 717, 896],
  [1920, 1080, 98, 86, 726, 907],
  [1080, 1920, 110, 134, 860, 1075],
])(
  "mounts every transformed pixel inside the %i×%i campaign",
  async (width, height, left, top, w, h) => {
    const graphic = await sharp(
      Buffer.from(
        '<svg width="80" height="100"><rect width="80" height="100" fill="#254661"/><circle cx="40" cy="30" r="26" fill="#db2831"/></svg>',
      ),
    )
      .png()
      .toBuffer();
    const rendered = await renderDeliverable(
      graphic,
      { template: "campaign", revision: "1", width, height, text: ["Launch", "June 1"] },
      graphic,
    );
    expect(rendered.info).toMatchObject({ width, height });
    const artwork = await sharp(graphic).resize({ height: h }).removeAlpha().raw().toBuffer();
    const crop = await sharp(rendered.data)
      .extract({ left, top, width: w, height: h })
      .removeAlpha()
      .raw()
      .toBuffer();
    expect(crop.equals(artwork)).toBe(true);
    const mat = await sharp(rendered.data)
      .extract({ left: left - 1, top, width: 1, height: h })
      .removeAlpha()
      .raw()
      .toBuffer();
    expect(mat.every((channel) => channel === 255)).toBe(true);
    // The ink in the caption field must lie entirely inside its inset.
    const wide = width > height;
    const fieldLeft = wide ? Math.round(width * 0.48) : 0;
    const fieldTop = wide ? 0 : Math.round(height * 0.67);
    const field = await sharp(rendered.data)
      .extract({
        left: fieldLeft,
        top: fieldTop,
        width: width - fieldLeft,
        height: height - fieldTop,
      })
      .removeAlpha()
      .greyscale()
      .raw()
      .toBuffer();
    let ink = 0,
      outside = 0;
    for (let i = 0; i < field.length; i++) {
      if (field[i]! >= 100) continue;
      ink++;
      const x = fieldLeft + (i % (width - fieldLeft)),
        y = fieldTop + Math.floor(i / (width - fieldLeft));
      if (
        x < width * (wide ? 0.52 : 0.08) - 1 ||
        x > width * 0.94 ||
        y < height * (wide ? 0.08 : 0.7) - 1 ||
        y > height * 0.93
      )
        outside++;
    }
    expect(ink).toBeGreaterThan(0);
    expect(outside).toBe(0);
  },
);

it("sizes the cover panel to the actual headline ink and prints the approved brand rail", async () => {
  const width = 1080,
    height = 1350;
  const base = await sharp({ create: { width, height, channels: 3, background: "#eeeeee" } })
    .png()
    .toBuffer();
  const rendered = await renderDeliverable(base, {
    template: "carousel",
    revision: "1",
    width,
    height,
    text: ["把桌面留给创作"],
    color: "#167D72",
  });
  const { data, info } = await sharp(rendered.data)
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  expect(info).toMatchObject({ width, height, channels: 3 });
  let left = width,
    right = -1,
    top = height,
    bottom = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = 3 * (y * width + x);
      if (data[i]! > 40 || data[i + 1]! > 40 || data[i + 2]! > 40) continue;
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
    }
  }
  expect(left).toBeGreaterThanOrEqual(86);
  expect(right).toBeLessThan(994);
  expect(top).toBeGreaterThanOrEqual(945);
  expect(bottom).toBeLessThan(1256);
  expect(bottom - top).toBeGreaterThan(80); // Gate v2's caption measured 46 pixels tall.
  const pixel = (x: number, y: number) =>
    Array.from(data.subarray(3 * (y * width + x), 3 * (y * width + x) + 3));
  expect(pixel(58, top)).toEqual([22, 125, 114]);
  expect(pixel(80, bottom + 25)).toEqual([255, 255, 255]);
  expect(pixel(80, bottom + 45)).toEqual([238, 238, 238]);
});
