import { expect, it } from "vitest";
import { buildFalAngleInput } from "./fal-ordinary-images";

const request = {
  imageData: "https://example.com/source.png",
  horizontal: -45,
  vertical: 30,
  zoom: 5,
  outputSize: { width: 1312, height: 752 },
};
it("maps signed views to a single safe Qwen submission", () => {
  expect(buildFalAngleInput(request)).toEqual({
    image_urls: [request.imageData],
    horizontal_angle: 315,
    vertical_angle: 30,
    zoom: 5,
    image_size: request.outputSize,
    output_format: "png",
    enable_safety_checker: true,
    num_images: 1,
  });
  for (const [horizontal, angle] of [
    [-180, 180],
    [-90, 270],
    [0, 0],
    [90, 90],
    [180, 180],
  ])
    expect(buildFalAngleInput({ ...request, horizontal }).horizontal_angle).toBe(angle);
});
it("never lets missing or oversized geometry default to the source", () => {
  for (const outputSize of [undefined, { width: 1024, height: 1024 }])
    expect(() => buildFalAngleInput({ ...request, outputSize })).toThrow();
});
