import { publicMediaAssets } from "@repo/shared";
import { beforeEach, vi } from "vitest";
import { createMockServices } from "../../test/mocks";
import { loadDecompositionSource } from "./generation-task-context";
import { projectImageUploads } from "./image-edit-uploads";
import type { EmitActionContext } from "./tool-execution";

vi.mock("../../lib/composition-provenance", () => ({
  loadImageCompositions: vi.fn(async () => []),
}));
vi.mock("../../db", () => ({ db: {} }));
vi.mock("./conversation-image-revisions", async (original) => ({
  ...(await original<typeof import("./conversation-image-revisions")>()),
  loadConversationImageRevisions: vi.fn(),
}));
vi.mock("./question-canvas-context", () => ({ loadQuestionCanvasContext: vi.fn() }));
vi.mock("./image-edit-uploads", () => ({ projectImageUploads: vi.fn() }));
vi.mock("./generation-task-context", async (original) => ({
  ...(await original<typeof import("./generation-task-context")>()),
  loadDecompositionSource: vi.fn(),
}));
vi.mock("./decomposition-availability", () => ({ briaDecompositionUnavailable: vi.fn() }));
const mockSubmit = vi.hoisted(() =>
  vi.fn(async (_input: { request: { prompt?: string; referenceImages?: string[] } }) => ({
    id: "task",
    status: "queued",
  })),
);
vi.mock("../../lib/generation-task-service", async () => ({
  ...(await import("../../lib/generation-task-service-helpers")),
  submitGenerationTask: mockSubmit,
}));
export const submit = mockSubmit;
export const scene = publicMediaAssets["/background-remover/portrait-original.webp"]!.url;
export const style = publicMediaAssets["/background-remover/product-cutout.webp"]!.url;
export const shape = (id: string, url: string) => ({
  id,
  type: "image",
  x: 0,
  y: 0,
  w: 100,
  h: 100,
  props: { assetUrl: url },
});
export const photo = shape("shape:photo", scene);
export const palette = shape("shape:palette", style);
export const base = (): EmitActionContext => ({
  runId: "run",
  projectId: "project",
  userId: "user",
  aiService: createMockServices().aiService,
  toolResultTexts: [],
  userMessage: "Edit this image to black and white",
  referenceCatalog: [],
  canvasContext: {
    shapes: [photo, palette],
    selectedShapeIds: [],
    viewportBounds: { x: 0, y: 0, w: 100, h: 100 },
  },
});

beforeEach(() => {
  vi.mocked(projectImageUploads).mockReset().mockResolvedValue([]);
  vi.mocked(loadDecompositionSource).mockReset();
  submit.mockClear();
});
