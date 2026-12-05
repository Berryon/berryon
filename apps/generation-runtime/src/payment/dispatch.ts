import {
  PAYMENT_NOTIFICATION_WORKFLOW_SCHEMA_VERSION,
  type PaymentNotificationWorkflowParams,
} from "./types";

export type PaymentWorkflowInstanceStatus = Record<string, unknown>;

export interface PaymentNotificationWorkflowInstanceLike {
  id: string;
  status(): Promise<PaymentWorkflowInstanceStatus>;
}

export interface PaymentNotificationWorkflowBindingLike {
  create(options: {
    id: string;
    params: PaymentNotificationWorkflowParams;
  }): Promise<PaymentNotificationWorkflowInstanceLike>;
  get(id: string): Promise<PaymentNotificationWorkflowInstanceLike>;
}

export type PaymentNotificationDispatchResult =
  | { kind: "created"; workflowInstanceId: string }
  | {
      kind: "duplicate";
      workflowInstanceId: string;
      existingStatus: PaymentWorkflowInstanceStatus;
    };

export async function dispatchPaymentNotificationWorkflow(
  binding: PaymentNotificationWorkflowBindingLike,
  notificationId: string,
): Promise<PaymentNotificationDispatchResult> {
  const params: PaymentNotificationWorkflowParams = {
    notificationId,
    schemaVersion: PAYMENT_NOTIFICATION_WORKFLOW_SCHEMA_VERSION,
  };

  try {
    const instance = await binding.create({ id: notificationId, params });
    return { kind: "created", workflowInstanceId: instance.id };
  } catch (createError) {
    try {
      const existing = await binding.get(notificationId);
      const existingStatus = await existing.status();
      return {
        kind: "duplicate",
        workflowInstanceId: existing.id,
        existingStatus,
      };
    } catch {
      throw createError;
    }
  }
}
