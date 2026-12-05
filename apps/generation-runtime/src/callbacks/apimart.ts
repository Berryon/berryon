import { z } from "zod";
import { type TimingSafeCrypto, verifyServiceToken } from "../security/service-token";
import type { PreparedAttempt, WorkflowTaskRecord } from "../workflow/contracts";
import {
  type CallbackReceipt,
  callbackToken,
  createCallbackUrl,
  callbackError as json,
  type ReceiptRecorder,
  type ReceiptResult,
  readCallbackBody,
  callbackTargetSchema as targetSchema,
} from "./shared";

export const APIMART_CALLBACK_MAX_BYTES = 64 * 1024;
const receiptSchema = z.object({
  id: z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_-]{0,255}$/),
  status: z.enum(["completed", "failed"]),
});

export type ApimartCallbackReceipt = CallbackReceipt;
export type ApimartReceiptResult = ReceiptResult;
export type ApimartReceiptRecorder = ReceiptRecorder;

/** APIMart appends /callback to this base URL. The token is our capability, not a provider signature. */
export async function createApimartWebhookUrl(
  baseUrl: string,
  secret: string,
  input: { task: WorkflowTaskRecord; attempt: PreparedAttempt },
): Promise<string> {
  return createCallbackUrl("apimart", baseUrl, secret, input);
}

export async function handleApimartWebhook(
  request: Request,
  options: {
    secret: string;
    recordReceipt: ApimartReceiptRecorder;
    cryptoImpl?: TimingSafeCrypto;
  },
): Promise<Response> {
  const path = new URL(request.url).pathname;
  const match = /^\/provider-callback\/apimart\/([^/]+)\/([^/]+)\/([a-f0-9]{64})\/callback$/.exec(
    path,
  );
  if (!match || request.method !== "POST") return json("not_found", 404);
  const target = targetSchema.safeParse({ taskId: match[1], attemptId: match[2] });
  if (!target.success) return json("invalid_callback_target", 400);
  try {
    const expected = await callbackToken(
      "apimart",
      options.secret,
      target.data.taskId,
      target.data.attemptId,
    );
    if (!(await verifyServiceToken(match[3], expected, options.cryptoImpl))) {
      return json("unauthorized", 401);
    }
  } catch {
    return json("callback_unavailable", 503);
  }
  let receipt: z.infer<typeof receiptSchema>;
  try {
    const body = await readCallbackBody(request, APIMART_CALLBACK_MAX_BYTES);
    if (body === null) return json("callback_too_large", 413);
    receipt = receiptSchema.parse(JSON.parse(new TextDecoder().decode(body)));
  } catch {
    return json("invalid_callback", 400);
  }
  try {
    // Status and output URLs are deliberately discarded. Recovery must query APIMart itself.
    const result = await options.recordReceipt({
      ...target.data,
      providerRequestId: receipt.id,
    });
    if (result === "not_found") return json("callback_target_not_found", 404);
    if (result === "conflict") return json("callback_identity_conflict", 409);
    return Response.json(
      { accepted: true },
      { status: 202, headers: { "cache-control": "no-store" } },
    );
  } catch {
    return json("callback_persistence_unavailable", 503);
  }
}
