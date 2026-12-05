import type { IAIService } from "../services/types";

export const DEFAULT_MOCK_DECOMPOSE_RESULT: Awaited<ReturnType<IAIService["decomposeImage"]>> = {
  layers: [
    {
      type: "background",
      imageData: Buffer.from("mock-background"),
      mimeType: "image/png",
      index: 0,
      bbox: { x: 0, y: 0, w: 1, h: 1 },
    },
    {
      type: "subject",
      imageData: Buffer.from("mock-subject-1"),
      mimeType: "image/png",
      index: 1,
      bbox: { x: 0.25, y: 0.25, w: 0.5, h: 0.5 },
    },
  ],
  totalDurationMs: 2000,
};
