import { describe, expect, it, vi } from "vitest";
import type { PreparedAttempt, WorkflowTaskRecord } from "../../workflow/contracts";
import { needsInputPreparation, ServiceBindingInputPreparer } from "./input-preparer";

describe("provider reference preparation", () => {
  it.each([false, true])(
    "prepares expand source with compiled spec=%s and carries actual dimensions only on the provider task",
    async (compiled) => {
      const task: WorkflowTaskRecord = {
        taskId: "task",
        status: "queued",
        provider: "fal",
        providerModel: "fal-ai/flux-2-pro/outpaint",
        requestPayload: {
          operation: "expand",
          inputPreparation: "media-v1",
          ...(compiled
            ? {
                executionSpec: {
                  version: 1,
                  adapterKind: "fal-expand",
                  endpoint: "fal-ai/flux-2-pro/outpaint",
                  input: {
                    image_url: "https://img.berryon.ai/source.png",
                    expand_left: 200,
                    expand_right: 200,
                    expand_top: 100,
                    expand_bottom: 100,
                    custom_flag: true,
                  },
                },
              }
            : {}),
          payload: {
            imageData: "https://img.berryon.ai/source.png",
            sourceWidth: 1000,
            sourceHeight: 800,
            targetWidth: 1400,
            targetHeight: 1000,
            offsetX: 200,
            offsetY: 100,
          },
        },
        stateVersion: 1,
        cancellationRequestedAt: null,
      };
      const materialize = vi.fn().mockResolvedValue({
        status: "succeeded",
        artifacts: [
          {
            r2Key: "generation-prepared/task/attempt/0",
            mediaType: "image",
            mimeType: "image/webp",
            fileSize: 100,
            width: 500,
            height: 400,
          },
        ],
      });
      const preparer = new ServiceBindingInputPreparer({ materialize }, "https://img.berryon.ai/");

      const prepared = await preparer.prepare(task, {
        attemptId: "attempt",
      } as PreparedAttempt);

      expect(prepared.requestPayload).toMatchObject({
        operation: "expand",
        payload: {
          imageData: "https://img.berryon.ai/generation-prepared/task/attempt/0",
          sourceWidth: 1000,
          sourceHeight: 800,
          actualWidth: 500,
          actualHeight: 400,
        },
      });
      expect(task.requestPayload).toMatchObject({
        payload: {
          imageData: "https://img.berryon.ai/source.png",
          sourceWidth: 1000,
          sourceHeight: 800,
        },
      });
      expect(task.requestPayload).not.toHaveProperty("payload.actualWidth");
      if (compiled) {
        expect(prepared.requestPayload).toMatchObject({
          executionSpec: {
            input: {
              image_url: "https://img.berryon.ai/generation-prepared/task/attempt/0",
              expand_left: 100,
              expand_right: 100,
              expand_top: 50,
              expand_bottom: 50,
              custom_flag: true,
            },
          },
        });
        expect(task.requestPayload).toMatchObject({
          executionSpec: { input: { expand_left: 200 } },
        });
      }
      expect(materialize).toHaveBeenCalledWith({
        taskId: "task",
        attemptId: "attempt",
        purpose: "input",
        outputs: [
          {
            sourceUrl: "https://img.berryon.ai/source.png",
            index: 0,
            mediaType: "image",
            imageFormat: "preserve",
          },
        ],
      });
    },
  );

  it("requests Bria's 800px limit and rejects oversized prepared input before submission", async () => {
    const task: WorkflowTaskRecord = {
      taskId: "task",
      status: "queued",
      provider: "fal",
      providerModel: "bria-ad-delayer",
      requestPayload: {
        operation: "decompose",
        inputPreparation: "media-v1",
        payload: { imageUrl: "https://img.berryon.ai/ad.png", model: "bria-ad-delayer" },
      },
      stateVersion: 1,
      cancellationRequestedAt: null,
    };
    const artifact = {
      r2Key: "generation-prepared/task/attempt/0",
      mediaType: "image",
      mimeType: "image/png",
      fileSize: 100,
      width: 800,
      height: 600,
    };
    const materialize = vi.fn().mockResolvedValue({ status: "succeeded", artifacts: [artifact] });
    const preparer = new ServiceBindingInputPreparer({ materialize }, "https://img.berryon.ai");
    const attempt = { attemptId: "attempt" } as PreparedAttempt;
    await preparer.prepare(task, attempt);
    expect(materialize).toHaveBeenCalledWith(
      expect.objectContaining({ outputs: [expect.objectContaining({ resizeMaxDimension: 800 })] }),
    );
    materialize.mockResolvedValueOnce({
      status: "succeeded",
      artifacts: [{ ...artifact, width: 801 }],
    });
    await expect(preparer.prepare(task, attempt)).rejects.toThrow("dimension limit");
  });
  it.each([false, true])(
    "preserves ordinary references with compiled spec=%s, including old media-v1 tasks",
    async (compiled) => {
      const references = [
        "https://img.berryon.ai/a.jpg",
        "https://img.berryon.ai/b.webp",
        "https://img.berryon.ai/c.png",
      ];
      const task: WorkflowTaskRecord = {
        taskId: "task",
        status: "queued",
        provider: "apimart",
        providerModel: "unknown-product-model",
        requestPayload: {
          operation: "generate",
          inputPreparation: "media-v1",
          ...(compiled
            ? {
                executionSpec: {
                  version: 1,
                  adapterKind: "apimart-image",
                  endpoint: "v1/images/generations",
                  input: {
                    model: "unknown-provider-model",
                    image_urls: references,
                    nested: { reference: references[1], unchanged: `prefix:${references[0]}` },
                  },
                },
              }
            : {}),
          payload: {
            prompt: "edit",
            model: "gpt-image-2",
            aspectRatio: "1:1",
            imageSize: "1K",
            numberOfImages: 1,
            referenceImages: references,
          },
        },
        stateVersion: 1,
        cancellationRequestedAt: null,
      };
      const attempt = { attemptId: "attempt" } as PreparedAttempt;
      const materialize = vi
        .fn()
        .mockRejectedValue(new Error("Ordinary references must not be converted"));
      const preparer = new ServiceBindingInputPreparer({ materialize }, "https://img.berryon.ai");
      expect(needsInputPreparation(task)).toBe(false);
      const prepared = await preparer.prepare(task, attempt);
      expect(prepared).toBe(task);
      expect(task.requestPayload).toMatchObject({ payload: { referenceImages: references } });
      expect(materialize).not.toHaveBeenCalled();
    },
  );

  it("keeps same-URL inpaint source and mask in their role-specific artifacts", async () => {
    const sourceUrl = "https://img.berryon.ai/shared.webp";
    const task: WorkflowTaskRecord = {
      taskId: "task",
      status: "queued",
      provider: "apimart",
      providerModel: "gpt-image-2-official",
      requestPayload: {
        operation: "inpaint",
        inputPreparation: "media-v1",
        executionSpec: {
          version: 1,
          adapterKind: "apimart-image",
          endpoint: "v1/images/generations",
          input: { image_urls: [sourceUrl], mask_url: sourceUrl },
        },
        payload: { prompt: "edit", imageData: sourceUrl, maskData: sourceUrl },
      },
      stateVersion: 1,
      cancellationRequestedAt: null,
    };
    const materialize = vi.fn(async (input: unknown) => {
      const index = (input as { outputs: { index: number }[] }).outputs[0]!.index;
      return {
        status: "succeeded",
        artifacts: [
          {
            r2Key: `generation-prepared/task/attempt/${index}`,
            mediaType: "image",
            mimeType: index === 0 ? "image/jpeg" : "image/png",
            fileSize: 100,
            width: 4,
            height: 3,
          },
        ],
      };
    });

    const prepared = await new ServiceBindingInputPreparer(
      { materialize },
      "https://img.berryon.ai",
    ).prepare(task, { attemptId: "attempt" } as PreparedAttempt);

    expect(prepared.requestPayload).toMatchObject({
      executionSpec: {
        input: {
          image_urls: ["https://img.berryon.ai/generation-prepared/task/attempt/0"],
          mask_url: "https://img.berryon.ai/generation-prepared/task/attempt/1",
        },
      },
    });
    expect(materialize.mock.calls[0]![0]).toMatchObject({
      outputs: [{ imageFormat: "preserve" }],
    });
  });

  it.each(["image/jpeg", "image/png"])(
    "accepts Seedream %s with restricted input policy",
    async (mimeType) => {
      const task = {
        taskId: "task",
        provider: "apimart",
        providerModel: "seedream-5-pro",
        requestPayload: {
          operation: "decompose",
          inputPreparation: "media-v1",
          payload: { imageUrl: "https://img.berryon.ai/source.webp", model: "seedream-5-pro" },
        },
      } as WorkflowTaskRecord;
      const artifact = {
        r2Key: "generation-prepared/task/attempt/0",
        mediaType: "image",
        mimeType,
        fileSize: 100,
        width: 1024,
        height: 1024,
      };
      const materialize = vi.fn().mockResolvedValue({ status: "succeeded", artifacts: [artifact] });
      const preparer = new ServiceBindingInputPreparer({ materialize }, "https://img.berryon.ai");
      const attempt = { attemptId: "attempt" } as PreparedAttempt;
      await preparer.prepare(task, attempt);
      expect(materialize).toHaveBeenCalledWith(
        expect.objectContaining({
          outputs: [expect.objectContaining({ imageFormat: "jpeg-or-png" })],
        }),
      );
      materialize.mockResolvedValueOnce({
        status: "succeeded",
        artifacts: [{ ...artifact, mimeType: "image/webp" }],
      });
      await expect(preparer.prepare(task, attempt)).rejects.toThrow("format");
    },
  );
});
