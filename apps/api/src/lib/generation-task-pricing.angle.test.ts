import { ANGLE_MODEL_ID, extractImageTaskPayload, findProviderForModel } from "@repo/shared";
import { expect, it, vi } from "vitest";
import { getRetryCapability } from "./generation-task-media-inputs";
import {
  buildRequestPayload,
  getProviderModel,
  getTaskQuote,
  verifiedAngleSize,
} from "./generation-task-pricing";

const probe = vi.hoisted(() => vi.fn());
const selfHost = vi.hoisted(() => vi.fn(() => false));
vi.mock("./media-resource-access", () => ({ readVerifiedImageDimensions: probe }));
vi.mock("./self-host-mode", () => ({ isSelfHostMode: selfHost }));
vi.mock("./generation-task-service-helpers", () => ({
  GenerationTaskSubmissionError: class extends Error {},
}));
vi.mock("./pricing-tariffs-loader", () => ({ refreshPricingTariffsIfStale: async () => null }));

const request = {
  projectId: "00000000-0000-4000-8000-000000000001",
  imageData: "https://img.berryon.ai/source.png",
  horizontal: -45,
  vertical: 30,
  zoom: 5,
};
it("prices and retries one fal output from verified source dimensions", async () => {
  probe.mockResolvedValue({ width: 1344, height: 768 });
  const outputSize = await verifiedAngleSize(request.imageData);
  expect(outputSize).toEqual({ width: 1312, height: 752 });
  expect(probe).toHaveBeenCalledWith(request.imageData);
  const command = { type: "image_angle" as const, request: { ...request, outputSize } };
  expect(getProviderModel(command)).toBe(ANGLE_MODEL_ID);
  expect(findProviderForModel(ANGLE_MODEL_ID)).toBe("fal");
  const requestPayload = buildRequestPayload(command);
  expect(extractImageTaskPayload(requestPayload)).toEqual({
    operation: "angle",
    inputPreparation: "media-v1",
    payload: command.request,
  });
  expect(
    getRetryCapability({ type: "image_generate", providerModel: ANGLE_MODEL_ID, requestPayload }),
  ).toEqual({
    taskType: "image_angle",
    mediaInputs: [request.imageData],
    imageInputs: [request.imageData],
  });
  await expect(getTaskQuote(command, {})).resolves.toMatchObject({
    supplierMicroUsd: 35000,
    microUsd: 42000,
  });
  expect(probe).toHaveBeenCalledTimes(1);
});
it("enforces source geometry even with a zero self-host reservation", async () => {
  selfHost.mockReturnValue(true);
  const command = { type: "image_angle" as const, request };
  probe
    .mockResolvedValueOnce({ width: 0, height: 100 })
    .mockResolvedValueOnce({ width: 500, height: 500 });
  await expect(getTaskQuote(command, {})).rejects.toThrow("dimensions");
  await expect(getTaskQuote(command, {})).resolves.toBeNull();
});
