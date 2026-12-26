import { MEDIA_CDN_HOSTS } from "@repo/shared";
import fc from "fast-check";
import { expect, it, vi } from "vitest";
import { imageKeysFromMediaInputs, isExtensionlessResultKey } from "./generation-media-moderation";
import {
  type TaskMediaInputSource,
  taskImageResourceReferences,
  taskResourceReferences,
} from "./generation-task-media-inputs";

vi.mock("../db", () => ({ db: {} }));

const output = fc.tuple(fc.uuid(), fc.uuid(), fc.nat());

it("deduplicates extensionless Workflow images across media hosts", () => {
  fc.assert(
    fc.property(output, ([task, attempt, index]) => {
      const key = `generation-results/${task}/${attempt}/${index}`;
      const urls = MEDIA_CDN_HOSTS.map((host) => `https://${host}/${key}`);
      expect(imageKeysFromMediaInputs(urls)).toEqual([key]);
    }),
  );
});

function moderatedKeys(task: TaskMediaInputSource) {
  return imageKeysFromMediaInputs(taskImageResourceReferences(task));
}

it.each(MEDIA_CDN_HOSTS)("moderates each still-image slot on %s", (host) => {
  fc.assert(
    fc.property(output, ([task, attempt, index]) => {
      for (const key of [
        (i: number) => `generation-results/${task}/${attempt}/${index + i}`,
        (i: number) => `projects/${task}/images/${attempt}-${index + i}.png`,
      ]) {
        const url = (i: number) => `https://${host}/${key(i)}`;
        const metadata = {
          exactLogo: { logoUrl: url(3), anchor: "center", widthFraction: 0.2, marginFraction: 0 },
          moodboard: {
            id: task,
            name: "Style",
            styleSummary: "",
            sourceReferenceImages: [url(4)],
            appliedReferenceImages: [url(5)],
            truncated: false,
          },
        };
        const overlays = [key(3), key(4), key(5)];
        const referenceImages = [url(0)];
        const image = { type: "image_generate", providerModel: "" } as const;
        const imageKeys = (requestPayload: TaskMediaInputSource["requestPayload"]) =>
          moderatedKeys({ ...image, requestPayload });
        expect(
          imageKeys({ operation: "generate", payload: { referenceImages }, metadata }),
        ).toEqual([key(0), ...overlays]);
        expect(
          imageKeys({
            operation: "inpaint",
            payload: { imageData: url(1), maskData: url(2), referenceImages },
          }),
        ).toEqual([key(1), key(2), key(0)]);
        for (const operation of ["upscale", "bg_remove", "vectorize", "expand"]) {
          expect(imageKeys({ operation, payload: { imageData: url(0) } })).toEqual([key(0)]);
        }
        expect(imageKeys({ operation: "decompose", payload: { imageUrl: url(0) } })).toEqual([
          key(0),
        ]);
        expect(
          moderatedKeys({
            type: "video_generate",
            providerModel: "",
            requestPayload: {
              operation: "video_generate",
              payload: { referenceImages, startImage: url(1), endImage: url(2) },
              metadata,
            },
          }),
        ).toEqual([key(0), key(1), key(2), ...overlays]);
        expect(
          moderatedKeys({
            type: "video_edit",
            providerModel: "",
            requestPayload: {
              operation: "video_edit",
              payload: { videoUrl: url(6), referenceImages },
              metadata,
            },
          }),
        ).toEqual([key(0), ...overlays]);
      }
    }),
  );
});

it.each(MEDIA_CDN_HOSTS)("keeps video and audio on %s for ownership only", (host) => {
  fc.assert(
    fc.property(output, ([task, attempt, index]) => {
      const base = `https://${host}/generation-results/${task}/${attempt}`;
      const videoUrl = `${base}/0`;
      const audio = `${base}/${index + 1}`;
      const generate = {
        type: "video_generate",
        providerModel: "",
        requestPayload: { referenceVideos: [videoUrl], referenceAudios: [audio] },
      } as const;
      const edit = { type: "video_edit", providerModel: "", requestPayload: { videoUrl } } as const;
      expect(moderatedKeys(generate)).toEqual([]);
      expect(moderatedKeys(edit)).toEqual([]);
      expect(taskResourceReferences(generate)).toEqual([videoUrl, audio]);
      expect(taskResourceReferences(edit)).toEqual([videoUrl]);
    }),
  );
});

it("only treats immutable results with undotted filenames as extensionless", () => {
  for (const attempt of ["a", "a-logo", "a-plate"]) {
    expect(isExtensionlessResultKey(`generation-results/t/${attempt}/0`)).toBe(true);
  }
  for (const key of [
    "staging/t/a/0",
    "generation-prepared/t/a/0",
    "generation-results/t/staging/0",
    "generation-results/t/../0",
    "generation-results/t/a/0.mp4",
    "generation-results/t/a/0.webm",
    "generation-results/t/a/0.png",
  ]) {
    expect(isExtensionlessResultKey(key)).toBe(false);
  }
});
