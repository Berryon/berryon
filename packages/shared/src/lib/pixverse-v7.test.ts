import { expect, it } from "vitest";
import {
  generateVideoSchema,
  generateVideoTaskSchema,
  marketingVideoGenerateSchema,
} from "../schemas/ai-image";
import { buildPixVerseApimartBody } from "./pixverse-v7";

const image = "https://example.com/test.png";
const base = { model: "pixverse-v7", prompt: "move", duration: 5, aspectRatio: "16:9" };
it("validates PixVerse limits on public, project and task requests", () => {
  for (const schema of [
    generateVideoSchema,
    generateVideoTaskSchema,
    marketingVideoGenerateSchema,
  ]) {
    const input =
      schema === marketingVideoGenerateSchema
        ? base
        : { ...base, projectId: "12345678-1234-4234-8234-123456789012" };
    for (const valid of [
      { duration: 3 },
      { duration: 45, resolution: "2k" },
      { startImage: image },
      { videoInputMode: "reference", referenceImages: Array(30).fill(image), aspectRatio: "auto" },
    ]) {
      expect(schema.safeParse({ ...input, ...valid }).success).toBe(true);
    }
    for (const invalid of [
      { duration: 2 },
      { duration: 46 },
      { duration: 3.5 },
      { resolution: "4k" },
      { aspectRatio: "auto" },
      { referenceImages: Array(31).fill(image) },
      { startImage: image, endImage: image },
      { referenceVideos: [image] },
      { referenceAudios: [image] },
      { videoInputMode: "reference" },
      { videoInputMode: "first-frame", referenceImages: [image, image] },
      { startImage: image, aspectRatio: "auto" },
      { startImage: image, referenceImages: [image] },
    ]) {
      expect(schema.safeParse({ ...input, ...invalid }).success).toBe(false);
    }
  }
});
it("spaces only mentions of supplied images without consuming digit prefixes", () => {
  const prompt = "@Image10转向@Image1, @Image2  end @Image11 @Image1";
  expect(buildPixVerseApimartBody({ prompt, referenceImages: Array(10).fill(image) }).prompt).toBe(
    "@Image10 转向@Image1 , @Image2  end @Image11 @Image1 ",
  );
});

it("renders Flow slots and standalone mentions without altering identifiers", () => {
  const prompt =
    "用{{Image 1}}和{{Image 10}}。{{Image 11}} user@Image1.com @Image1x 看@Image1转身 @Image10!";
  expect(buildPixVerseApimartBody({ prompt, referenceImages: Array(10).fill(image) }).prompt).toBe(
    "用@Image1 和@Image10 。{{Image 11}} user@Image1.com @Image1x 看@Image1 转身 @Image10 !",
  );
});
it("defaults a single public image to reference mode before validation and submission", () => {
  for (const aspectRatio of ["auto", "16:9"]) {
    const request = marketingVideoGenerateSchema.parse({
      ...base,
      aspectRatio,
      referenceImages: [image],
    });
    expect(request.videoInputMode).toBe("reference");
    expect(buildPixVerseApimartBody(request)).toMatchObject({
      aspect_ratio: aspectRatio,
      image_references: [{ url: image, ref_name: "Image1" }],
    });
  }
  expect(
    marketingVideoGenerateSchema.safeParse({
      ...base,
      aspectRatio: "auto",
      referenceImages: [image],
      videoInputMode: "first-frame",
    }).success,
  ).toBe(false);
});
