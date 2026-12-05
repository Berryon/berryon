import { z } from "zod";
import type { PreparedAttempt, WorkflowTaskRecord } from "../workflow/contracts";

export const callbackTargetSchema = z.object({ taskId: z.guid(), attemptId: z.guid() });
export type CallbackReceipt = { taskId: string; attemptId: string; providerRequestId: string };
export type ReceiptResult = "accepted" | "not_found" | "conflict";
export type ReceiptRecorder = (receipt: CallbackReceipt) => Promise<ReceiptResult>;

export function hex(bytes: ArrayBuffer): string {
  return Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export async function callbackToken(
  provider: "apimart" | "fal",
  secret: string,
  taskId: string,
  attemptId: string,
): Promise<string> {
  if (secret.length < 32) throw new Error(`${provider}_callback_secret_invalid`);
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  return hex(
    await crypto.subtle.sign(
      "HMAC",
      key,
      encoder.encode(`berryon:${provider}:callback:v1\n${taskId}\n${attemptId}`),
    ),
  );
}

export async function createCallbackUrl(
  provider: "apimart" | "fal",
  baseUrl: string,
  secret: string,
  input: { task: WorkflowTaskRecord; attempt: PreparedAttempt },
): Promise<string> {
  const base = new URL(baseUrl);
  if (
    base.protocol !== "https:" ||
    base.username ||
    base.password ||
    base.pathname !== "/" ||
    base.search ||
    base.hash
  ) {
    throw new Error(`${provider}_callback_base_must_be_https_origin`);
  }
  const target = callbackTargetSchema.parse({
    taskId: input.task.taskId,
    attemptId: input.attempt.attemptId,
  });
  if (input.task.provider !== provider) throw new Error(`${provider}_callback_provider_invalid`);
  const token = await callbackToken(provider, secret, target.taskId, target.attemptId);
  return `${base.origin}/provider-callback/${provider}/${target.taskId}/${target.attemptId}/${token}`;
}

export function callbackError(error: string, status: number): Response {
  return Response.json({ error }, { status, headers: { "cache-control": "no-store" } });
}

/** Preserve raw bytes for signature verification, including streamed and multibyte bodies. */
export async function readCallbackBody(
  request: Pick<Request, "body" | "headers">,
  maxBytes: number,
): Promise<Uint8Array<ArrayBuffer> | null> {
  if (Number(request.headers.get("content-length")) > maxBytes) return null;
  if (!request.body) return new Uint8Array();
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const chunk = await reader.read();
      if (chunk.done) break;
      size += chunk.value.byteLength;
      if (size > maxBytes) {
        await reader.cancel();
        return null;
      }
      chunks.push(chunk.value);
    }
  } finally {
    reader.releaseLock();
  }
  const body = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return body;
}
