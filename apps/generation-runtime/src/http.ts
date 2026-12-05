import { z } from "zod";
import { type ApimartReceiptRecorder, handleApimartWebhook } from "./callbacks/apimart";
import { type FalReceiptRecorder, handleFalWebhook } from "./callbacks/fal";
import {
  dispatchGenerationWorkflow,
  type GenerationWorkflowBindingLike,
} from "./dispatch/dispatch";
import type { MediaCanaryResult } from "./media-canary";
import {
  dispatchPaymentNotificationWorkflow,
  type PaymentNotificationWorkflowBindingLike,
} from "./payment/dispatch";
import { paymentNotificationsEnabled } from "./payment/enabled";
import type { RuntimeEnv } from "./runtime-env";
import { extractBearerToken, verifyServiceToken } from "./security/service-token";

const dispatchRequestSchema = z
  .object({
    taskId: z.guid(),
    workflowInstanceId: z.guid(),
  })
  .strict()
  .superRefine((value, context) => {
    if (value.taskId !== value.workflowInstanceId) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["workflowInstanceId"],
        message: "workflowInstanceId must equal taskId",
      });
    }
  });

const paymentDispatchRequestSchema = z
  .object({
    notificationId: z.guid(),
    workflowInstanceId: z.guid(),
  })
  .strict()
  .superRefine((value, context) => {
    if (value.notificationId !== value.workflowInstanceId) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["workflowInstanceId"],
        message: "workflowInstanceId must equal notificationId",
      });
    }
  });

type RuntimeDispatchEnv = Pick<
  RuntimeEnv,
  "GENERATION_RUNTIME_SERVICE_TOKEN" | "MEDIA_CANARY_TOKEN"
> &
  Partial<Pick<RuntimeEnv, "PAYMENT_NOTIFICATIONS_ENABLED">>;

function json(data: unknown, status = 200): Response {
  return Response.json(data, { status, headers: { "cache-control": "no-store" } });
}

async function parseJson(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    return null;
  }
}

export async function handleRequest(
  request: Request,
  env: RuntimeDispatchEnv,
  workflow: GenerationWorkflowBindingLike,
  paymentWorkflow?: PaymentNotificationWorkflowBindingLike,
  recordApimartReceipt?: ApimartReceiptRecorder,
  recordFalReceipt?: FalReceiptRecorder,
  runCanary?: () => Promise<MediaCanaryResult>,
): Promise<Response> {
  const url = new URL(request.url);

  if (request.method === "GET" && url.pathname === "/health") {
    return json({ ok: true, service: "generation-runtime" });
  }

  if (url.pathname.startsWith("/provider-callback/apimart/")) {
    if (!recordApimartReceipt) return json({ error: "callback_unavailable" }, 503);
    return handleApimartWebhook(request, {
      secret: env.GENERATION_RUNTIME_SERVICE_TOKEN,
      recordReceipt: recordApimartReceipt,
    });
  }

  if (url.pathname.startsWith("/provider-callback/fal/")) {
    if (!recordFalReceipt) return json({ error: "callback_unavailable" }, 503);
    return handleFalWebhook(request, {
      secret: env.GENERATION_RUNTIME_SERVICE_TOKEN,
      recordReceipt: recordFalReceipt,
    });
  }

  const isGenerationDispatch = request.method === "POST" && url.pathname === "/internal/dispatch";
  const isPaymentDispatch =
    request.method === "POST" && url.pathname === "/internal/payment-dispatch";
  const isCanary = request.method === "POST" && url.pathname === "/internal/media-input-canary";
  if (!isGenerationDispatch && !isPaymentDispatch && !isCanary) {
    return json({ error: "not_found" }, 404);
  }

  const token = extractBearerToken(request.headers.get("authorization"));
  const expectedToken = isCanary ? env.MEDIA_CANARY_TOKEN : env.GENERATION_RUNTIME_SERVICE_TOKEN;
  if (!token || !expectedToken || !(await verifyServiceToken(token, expectedToken))) {
    return json({ error: "unauthorized" }, 401);
  }

  if (isCanary) {
    if (!runCanary) return json({ error: "canary_unavailable" }, 503);
    const result = await runCanary();
    return json(result, result.ok ? 200 : 503);
  }

  if (isPaymentDispatch) {
    if (!paymentNotificationsEnabled(env.PAYMENT_NOTIFICATIONS_ENABLED)) {
      return json({ error: "payment_workflow_disabled" }, 503);
    }
    const parsed = paymentDispatchRequestSchema.safeParse(await parseJson(request));
    if (!parsed.success) {
      return json(
        {
          error: "invalid_request",
          issues: parsed.error.issues.map(({ path, message }) => ({ path, message })),
        },
        400,
      );
    }
    if (!paymentWorkflow) return json({ error: "payment_workflow_unavailable" }, 503);
    const result = await dispatchPaymentNotificationWorkflow(
      paymentWorkflow,
      parsed.data.notificationId,
    );
    return json(result, result.kind === "created" ? 202 : 200);
  }

  const parsed = dispatchRequestSchema.safeParse(await parseJson(request));
  if (!parsed.success) {
    return json(
      {
        error: "invalid_request",
        issues: parsed.error.issues.map(({ path, message }) => ({ path, message })),
      },
      400,
    );
  }

  const result = await dispatchGenerationWorkflow(workflow, parsed.data.taskId);
  return json(result, result.kind === "created" ? 202 : 200);
}
