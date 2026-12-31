import {
  type GenerateVideoTaskRequest,
  IMAGE_MODEL_REGISTRY,
  VIDEO_MODEL_REGISTRY,
} from "@repo/shared";
import fc from "fast-check";
import { expect, it } from "vitest";
import { buildApimartImageGenerationBody, canApimartExecuteModel } from "./apimart-image-adapter";
import {
  buildApimartMidjourneyBody,
  canApimartMidjourneyExecuteModel,
} from "./apimart-midjourney-adapter";
import {
  buildApimartVideoGenerationBody,
  canApimartExecuteVideoModel,
} from "./apimart-video-request";
import {
  buildFalVideoRequest,
  canFalExecuteImageModel,
  canFalExecuteVideoModel,
} from "./fal-ai-utils";
import { getGenerationMediaReferences } from "./generation-input-staging";
import { taskResourceReferences } from "./generation-task-media-inputs";
import type { GenerateImageParams, GenerateVideoParams } from "./generation-types";

it("keeps the exceptions in the self-host image coverage table explicit", () => {
  const models = Object.values(IMAGE_MODEL_REGISTRY).map(({ id }) => id);
  expect(models.filter((id) => !canFalExecuteImageModel(id)).sort()).toEqual([
    "gpt-image-1.5",
    "midjourney-v7",
    "midjourney-v8.1",
    "midjourney-v8.2",
  ]);
  expect(
    models.filter((id) => !canApimartExecuteModel(id) && !canApimartMidjourneyExecuteModel(id)),
  ).toEqual(["ideogram-4.5"]);
});

it.each(Object.values(IMAGE_MODEL_REGISTRY).filter(({ id }) => id !== "ideogram-4.5"))(
  "builds text and image prompts on APIMart for $id",
  (model) => {
    const url = "https://img.berryon.ai/projects/p/images/a.png";
    for (const withImage of [false, true]) {
      const params: GenerateImageParams = {
        model: model.id,
        prompt: "A still life",
        numberOfImages: model.fixedOutputCount ?? 1,
        aspectRatio: model.supportsCustomDimensions ? "auto" : model.supportedAspectRatios[0],
        imageSize: model.supportedSizes[0],
        quality: model.supportsQuality ? "medium" : undefined,
        referenceImages: withImage ? [url] : undefined,
        longImage: model.longImage
          ? { skill: "webpage", webpageRoles: withImage ? ["style"] : [] }
          : undefined,
      };
      const body = canApimartMidjourneyExecuteModel(model.id)
        ? buildApimartMidjourneyBody(params)
        : buildApimartImageGenerationBody(params);
      expect(JSON.stringify(body).includes(url)).toBe(withImage);
    }
  },
);

it.each(Object.values(VIDEO_MODEL_REGISTRY))(
  "preserves every input for the canvas modes on $id with every supported provider",
  (model) => {
    const first = "https://example.com/first.png";
    const last = "https://example.com/last.png";
    const clip = "https://example.com/motion.mp4";
    const sound = "https://example.com/sound.mp3";
    const onApimart = model.id !== "muse-video-2-fast";
    expect(canApimartExecuteVideoModel(model.id)).toBe(onApimart);
    expect(canFalExecuteVideoModel(model.id)).toBe(true);
    const check = (inputs: Partial<GenerateVideoParams>, expected: string[]) => {
      const params: GenerateVideoParams = {
        model: model.id,
        prompt: "A moving train",
        duration: model.id.startsWith("veo-") ? 4 : 5,
        aspectRatio: "16:9",
        ...inputs,
      };
      const fal = buildFalVideoRequest(params);
      const bodies: object[] = [fal.input];
      if (onApimart) bodies.push(buildApimartVideoGenerationBody(params));
      expect(fal.mode).toBe(
        !expected.length
          ? "text-to-video"
          : model.id.startsWith("muse-video-2") && inputs.referenceVideos?.length
            ? "video-to-video"
            : inputs.videoInputMode === "reference"
              ? "reference-to-video"
              : "image-to-video",
      );
      for (const body of bodies) {
        const urls = JSON.stringify(body).match(/https:\/\/example\.com\/[\w.]+/g) ?? [];
        expect([...urls].sort()).toEqual([...expected].sort());
        if (inputs.endImage) expect(urls).toEqual([first, last]);
      }
    };
    check({}, []);
    if (model.maxReferenceImages === 0) return;
    check({ videoInputMode: "first-frame", startImage: first }, [first]);
    check({ videoInputMode: "first-frame", referenceImages: [first] }, [first]);
    if (model.supportsStartEndFrames)
      check({ videoInputMode: "start-end", startImage: first, endImage: last }, [first, last]);
    if ((model.maxReferenceImages ?? 1) > 1)
      check({ videoInputMode: "reference", referenceImages: [first, last] }, [first, last]);
    if (model.maxReferenceVideos) {
      const refs: Partial<GenerateVideoParams> = {
        videoInputMode: "reference",
        referenceVideos: [clip],
        referenceVideoSeconds: [5],
      };
      check(refs, [clip]);
      check({ ...refs, referenceImages: [first] }, [clip, first]);
      if (model.maxReferenceAudios)
        check(
          {
            ...refs,
            referenceImages: [first],
            referenceAudios: [sound],
            referenceAudioSeconds: [3],
          },
          [clip, first, sound],
        );
    }
  },
);

it("authorizes all media at submission and retry for both stored payload formats", () => {
  fc.assert(
    fc.property(
      fc.array(fc.uuid(), { minLength: 1, maxLength: 5 }),
      fc.boolean(),
      (ids, tagged) => {
        const videos = ids.map((id) => `https://example.com/${id}.mp4`);
        const audio = ids.map((id) => `https://example.com/${id}.mp3`);
        const images = ["https://example.com/image.png"];
        const request: GenerateVideoTaskRequest = {
          projectId: "p",
          model: "happywan",
          prompt: "A moving train",
          aspectRatio: "16:9",
          duration: 5,
          referenceImages: images,
          referenceVideos: videos,
          referenceAudios: audio,
          referenceVideoSeconds: ids.map(() => 3),
          referenceAudioSeconds: ids.map(() => 3),
          videoInputMode: "reference",
        };
        const references = [...images, ...videos, ...audio];
        expect(getGenerationMediaReferences({ type: "video_generate", request })).toEqual(
          references,
        );
        expect(
          taskResourceReferences({
            type: "video_generate",
            providerModel: request.model,
            requestPayload: tagged ? { operation: "video_generate", payload: request } : request,
          }),
        ).toEqual(references);
      },
    ),
  );
});
