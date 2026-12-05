import sharp from "sharp";

export const fittingCopy = ["夏日发布 Summer launch", "12月3日"];
// Four shaped lines plus the date fit the tall layouts, but exceed the wide banner's budget.
export const multilineCopy = ["One\nTwo\nThree\nFour", "June 1"];
export const widePoint = Array.from({ length: 3 }, () => "W".repeat(24)).join("\n");
export async function markFixture(kind: "transparent" | "faint" | "speck" | "visible") {
  const alpha = { transparent: 0, faint: 8, speck: 255, visible: 255 }[kind];
  const width = 100;
  const data = Buffer.alloc(width * width * 4);
  const count = kind === "speck" ? 1 : 2500;
  for (let i = 0; i < count; i++) {
    data[4 * i] = 255;
    data[4 * i + 3] = alpha;
  }
  return sharp(data, { raw: { width, height: width, channels: 4 } })
    .png()
    .toBuffer();
}
