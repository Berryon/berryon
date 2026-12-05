import { WorkflowEntrypoint, type WorkflowEvent, type WorkflowStep } from "cloudflare:workers";
import type { RuntimeEnv } from "../runtime-env";
import { createFeishuPaymentSender } from "./feishu";
import { runPaymentNotificationWorkflow } from "./run";
import { PostgresPaymentNotificationStore } from "./store";
import {
  type PaymentNotificationWorkflowParams,
  parsePaymentNotificationWorkflowParams,
} from "./types";

export * from "./dispatch";
export * from "./errors";
export * from "./feishu";
export * from "./run";
export * from "./store";
export * from "./types";

export class PaymentNotificationWorkflow extends WorkflowEntrypoint<
  RuntimeEnv,
  PaymentNotificationWorkflowParams
> {
  override async run(event: WorkflowEvent<PaymentNotificationWorkflowParams>, step: WorkflowStep) {
    if (!this.env.HYPERDRIVE?.connectionString) {
      throw new Error("Hyperdrive connection string is required by the payment runtime");
    }
    if (!this.env.FEISHU_PAYMENT_WEBHOOK_URL || !this.env.FEISHU_PAYMENT_WEBHOOK_SECRET) {
      throw new Error("Feishu payment notification secrets are required");
    }

    const store = new PostgresPaymentNotificationStore(this.env.HYPERDRIVE.connectionString);
    const send = createFeishuPaymentSender({
      webhookUrl: this.env.FEISHU_PAYMENT_WEBHOOK_URL,
      secret: this.env.FEISHU_PAYMENT_WEBHOOK_SECRET,
    });
    return runPaymentNotificationWorkflow(
      event.payload,
      event.instanceId,
      step,
      store,
      send,
      parsePaymentNotificationWorkflowParams,
    );
  }
}
