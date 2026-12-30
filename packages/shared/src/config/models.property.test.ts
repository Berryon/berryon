import fc from "fast-check";
import { expect, it } from "vitest";
import { IMAGE_MODEL_REGISTRY, VIDEO_MODEL_REGISTRY } from "./model-registry";
import {
  getAvailableVideoModels,
  getVideoModelConfig,
  IMAGE_MODEL_LIST,
  isAvailableVideoModel,
  VIDEO_MODEL_LIST,
} from "./models";

it("keeps retired IDs readable but removes them from every selection list", () => {
  const registry = { ...IMAGE_MODEL_REGISTRY, ...VIDEO_MODEL_REGISTRY };
  const retired = ["seedance-v1.5-pro", "gpt-image-1.5"];
  const selectable = [...IMAGE_MODEL_LIST, ...VIDEO_MODEL_LIST].map((model) => model.id);
  const videos = getAvailableVideoModels().map((model) => model.id);
  fc.assert(
    fc.property(
      fc.shuffledSubarray(Object.values(registry), { minLength: Object.keys(registry).length }),
      (models) => {
        for (const model of models) {
          const available = !retired.includes(model.id);
          expect(model.name).toBeTruthy();
          expect(selectable.includes(model.id)).toBe(available);
          if ("supportedDurations" in model) {
            expect(getVideoModelConfig(model.id)).toBe(model);
            expect(isAvailableVideoModel(model.id)).toBe(available);
            expect(videos.includes(model.id)).toBe(available);
          }
        }
      },
    ),
    { numRuns: 5 },
  );
});
