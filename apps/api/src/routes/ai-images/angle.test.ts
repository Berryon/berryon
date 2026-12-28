import { expect, it, vi } from "vitest";
import angle from "./angle";

const submit = vi.hoisted(() => vi.fn());
vi.mock("../../db", () => ({}));
vi.mock("../../lib/generation-task-service", () => ({
  submitGenerationTask: submit,
  GenerationTaskSubmissionError: class extends Error {},
}));
vi.mock("../../lib/mock-session", () => ({
  getSessionOrMock: async () => ({ user: { id: "user" } }),
}));
vi.mock("./helpers", async (original) => ({
  ...(await original<typeof import("./helpers")>()),
  checkAIRateLimit: () => null,
}));

const request = {
  projectId: "00000000-0000-4000-8000-000000000001",
  imageData: "https://img.berryon.ai/projects/p/images/image.png",
  horizontal: -45,
  vertical: 30,
  zoom: 5,
};
const post = (body: object) =>
  angle.request("/", {
    method: "POST",
    headers: { "content-type": "application/json", "Idempotency-Key": "attempt-1" },
    body: JSON.stringify({ ...request, ...body }),
  });
it("strips browser dimensions and forwards only a separate approval cap", async () => {
  submit.mockResolvedValue({ id: "task" });
  expect(
    (await post({ outputSize: { width: 4096, height: 4096 }, approvedMicroUsd: 42000 })).status,
  ).toBe(201);
  expect(submit).toHaveBeenCalledWith(
    expect.objectContaining({ type: "image_angle", request, userId: "user" }),
    { idempotencyKey: "attempt-1", approvedMicroUsd: 42000, approvalIsCap: true },
  );
  for (const body of [
    { approvedMicroUsd: -1 },
    { vertical: -45 },
    { horizontal: 181 },
    { zoom: 11 },
  ])
    expect((await post(body)).status).toBe(400);
  expect(submit).toHaveBeenCalledTimes(1);
});
