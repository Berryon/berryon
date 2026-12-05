import { describe, expect, it, vi } from "vitest";
import type { GenerationWorkflowBindingLike } from "../dispatch/dispatch";
import { handleRequest } from "../http";
import type { PaymentNotificationWorkflowBindingLike } from "./dispatch";

const NOTIFICATION_ID = "00000000-0000-4000-8000-000000000402";
const SERVICE_TOKEN = "payment-runtime-service-token-with-32-bytes";

const nodeSubtle = globalThis.crypto.subtle as unknown as {
  timingSafeEqual?: (first: ArrayBuffer, second: ArrayBuffer) => boolean;
};
if (!nodeSubtle.timingSafeEqual) {
  Object.defineProperty(nodeSubtle, "timingSafeEqual", {
    value: (first: ArrayBuffer, second: ArrayBuffer) => {
      const left = new Uint8Array(first);
      const right = new Uint8Array(second);
      if (left.length !== right.length) return false;
      let difference = 0;
      for (let index = 0; index < left.length; index += 1) difference |= left[index] ^ right[index];
      return difference === 0;
    },
  });
}

function generationBinding(): GenerationWorkflowBindingLike {
  return {
    create: vi.fn(),
    get: vi.fn(),
  };
}

function request(body: unknown) {
  return new Request("https://runtime.example/internal/payment-dispatch", {
    method: "POST",
    headers: {
      authorization: `Bearer ${SERVICE_TOKEN}`,
      "content-type": "application/json",
    },
    body: JSON.stringify(body),
  });
}

describe("payment dispatch HTTP adapter", () => {
  it("maps the existing envelope to the versioned Workflow payload", async () => {
    const paymentWorkflow: PaymentNotificationWorkflowBindingLike = {
      create: vi.fn().mockResolvedValue({ id: NOTIFICATION_ID, status: vi.fn() }),
      get: vi.fn(),
    };

    const response = await handleRequest(
      request({ notificationId: NOTIFICATION_ID, workflowInstanceId: NOTIFICATION_ID }),
      {
        GENERATION_RUNTIME_SERVICE_TOKEN: SERVICE_TOKEN,
        PAYMENT_NOTIFICATIONS_ENABLED: "true",
      },
      generationBinding(),
      paymentWorkflow,
    );

    expect(response.status).toBe(202);
    await expect(response.json()).resolves.toEqual({
      kind: "created",
      workflowInstanceId: NOTIFICATION_ID,
    });
    expect(paymentWorkflow.create).toHaveBeenCalledWith({
      id: NOTIFICATION_ID,
      params: { notificationId: NOTIFICATION_ID, schemaVersion: 1 },
    });
  });

  it("rejects an envelope whose identities do not match", async () => {
    const paymentWorkflow: PaymentNotificationWorkflowBindingLike = {
      create: vi.fn(),
      get: vi.fn(),
    };

    const response = await handleRequest(
      request({
        notificationId: NOTIFICATION_ID,
        workflowInstanceId: "00000000-0000-4000-8000-000000000403",
      }),
      {
        GENERATION_RUNTIME_SERVICE_TOKEN: SERVICE_TOKEN,
        PAYMENT_NOTIFICATIONS_ENABLED: "true",
      },
      generationBinding(),
      paymentWorkflow,
    );

    expect(response.status).toBe(400);
    expect(paymentWorkflow.create).not.toHaveBeenCalled();
  });

  it("does not create a Workflow while the legacy payment loop owns delivery", async () => {
    const paymentWorkflow: PaymentNotificationWorkflowBindingLike = {
      create: vi.fn(),
      get: vi.fn(),
    };

    const response = await handleRequest(
      request({ notificationId: NOTIFICATION_ID, workflowInstanceId: NOTIFICATION_ID }),
      {
        GENERATION_RUNTIME_SERVICE_TOKEN: SERVICE_TOKEN,
        PAYMENT_NOTIFICATIONS_ENABLED: "false",
      },
      generationBinding(),
      paymentWorkflow,
    );

    expect(response.status).toBe(503);
    expect(paymentWorkflow.create).not.toHaveBeenCalled();
  });
});
