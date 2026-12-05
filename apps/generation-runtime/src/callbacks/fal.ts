import { z } from "zod";
import { type TimingSafeCrypto, verifyServiceToken } from "../security/service-token";
import type { PreparedAttempt, WorkflowTaskRecord } from "../workflow/contracts";
import {
  type CallbackReceipt,
  callbackTargetSchema,
  callbackToken,
  createCallbackUrl,
  hex,
  callbackError as json,
  type ReceiptRecorder,
  type ReceiptResult,
  readCallbackBody,
} from "./shared";

export const FAL_CALLBACK_MAX_BYTES = 128 * 1024;
const JWKS_URL = "https://rest.fal.ai/.well-known/jwks.json";
const JWKS_CACHE_MS = 60 * 60 * 1000;
const JWKS_MAX_BYTES = 64 * 1024;
const keyCache = new WeakMap<typeof fetch, { expiresAt: number; keys: CryptoKey[] }>();
const jwksSchema = z.object({ keys: z.array(z.unknown()).min(1).max(32) });
const keySchema = z.object({ x: z.string().regex(/^[A-Za-z0-9_-]{43}=?$/) });
const identitySchema = z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_-]{0,255}$/);
const receiptSchema = z.object({ request_id: identitySchema, status: z.enum(["OK", "ERROR"]) });
const headersSchema = z.object({
  requestId: z.string().regex(/^[^\s]{1,256}$/),
  userId: z.string().regex(/^[^\s]{1,256}$/),
  timestamp: z.string().regex(/^\d{1,12}$/),
  signature: z.string().regex(/^[a-fA-F0-9]{128}$/),
});

export type FalCallbackReceipt = CallbackReceipt;
export type FalReceiptResult = ReceiptResult;
export type FalReceiptRecorder = ReceiptRecorder;

/** FAL posts to this exact URL; unlike APIMart it does not append /callback. */
export function createFalWebhookUrl(
  baseUrl: string,
  secret: string,
  input: { task: WorkflowTaskRecord; attempt: PreparedAttempt },
): Promise<string> {
  return createCallbackUrl("fal", baseUrl, secret, input);
}

async function verificationKeys(fetchImpl: typeof fetch, nowMs: number): Promise<CryptoKey[]> {
  const cached = keyCache.get(fetchImpl);
  if (cached && cached.expiresAt > nowMs) return cached.keys;
  const response = await fetchImpl(JWKS_URL, {
    signal: AbortSignal.timeout(5_000),
    redirect: "error",
  });
  if (!response.ok) throw new Error("fal_jwks_unavailable");
  const body = await readCallbackBody(response, JWKS_MAX_BYTES);
  if (body === null) throw new Error("fal_jwks_too_large");
  const jwks = jwksSchema.parse(JSON.parse(new TextDecoder().decode(body)));
  const keys: CryptoKey[] = [];
  for (const candidate of jwks.keys) {
    const parsed = keySchema.safeParse(candidate);
    if (!parsed.success) continue;
    try {
      const bytes = Uint8Array.from(
        atob(parsed.data.x.replace(/-/g, "+").replace(/_/g, "/")),
        (character) => character.charCodeAt(0),
      );
      keys.push(await crypto.subtle.importKey("raw", bytes, "Ed25519", false, ["verify"]));
    } catch {
      // One malformed/unsupported key must not hide a valid key during rotation.
    }
  }
  if (keys.length === 0) throw new Error("fal_jwks_invalid");
  keyCache.set(fetchImpl, { expiresAt: nowMs + JWKS_CACHE_MS, keys });
  return keys;
}

async function verifySignature(
  keys: CryptoKey[],
  signature: Uint8Array<ArrayBuffer>,
  message: Uint8Array<ArrayBuffer>,
) {
  for (const key of keys) {
    if (await crypto.subtle.verify("Ed25519", key, signature, message)) return true;
  }
  return false;
}

export async function handleFalWebhook(
  request: Request,
  options: {
    secret: string;
    recordReceipt: FalReceiptRecorder;
    cryptoImpl?: TimingSafeCrypto;
    fetchImpl?: typeof fetch;
    now?: () => number;
  },
): Promise<Response> {
  const match = /^\/provider-callback\/fal\/([^/]+)\/([^/]+)\/([a-f0-9]{64})$/.exec(
    new URL(request.url).pathname,
  );
  if (!match || request.method !== "POST") return json("not_found", 404);
  const target = callbackTargetSchema.safeParse({ taskId: match[1], attemptId: match[2] });
  if (!target.success) return json("invalid_callback_target", 400);
  try {
    const expected = await callbackToken(
      "fal",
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

  const headers = headersSchema.safeParse({
    requestId: request.headers.get("x-fal-webhook-request-id"),
    userId: request.headers.get("x-fal-webhook-user-id"),
    timestamp: request.headers.get("x-fal-webhook-timestamp"),
    signature: request.headers.get("x-fal-webhook-signature"),
  });
  const nowMs = (options.now ?? Date.now)();
  if (
    !headers.success ||
    Math.abs(Math.floor(nowMs / 1000) - Number(headers.data.timestamp)) > 300
  ) {
    return json("unauthorized", 401);
  }
  let body: Uint8Array<ArrayBuffer>;
  try {
    const bytes = await readCallbackBody(request, FAL_CALLBACK_MAX_BYTES);
    if (bytes === null) return json("callback_too_large", 413);
    body = bytes;
  } catch {
    return json("invalid_callback", 400);
  }
  try {
    // https://fal.ai/docs/documentation/model-apis/inference/webhooks
    const { requestId, userId, timestamp, signature } = headers.data;
    const bodyHash = hex(await crypto.subtle.digest("SHA-256", body));
    const message = new TextEncoder().encode([requestId, userId, timestamp, bodyHash].join("\n"));
    const signatureBytes = Uint8Array.from(signature.match(/../g)!, (byte) => parseInt(byte, 16));
    const fetchImpl = options.fetchImpl ?? fetch;
    const usedCachedKeys = (keyCache.get(fetchImpl)?.expiresAt ?? 0) > nowMs;
    let verified = await verifySignature(
      await verificationKeys(fetchImpl, nowMs),
      signatureBytes,
      message,
    );
    if (!verified && usedCachedKeys) {
      // Rotation can happen before cache expiry; FAL may retain large results for only minutes.
      keyCache.delete(fetchImpl);
      verified = await verifySignature(
        await verificationKeys(fetchImpl, nowMs),
        signatureBytes,
        message,
      );
    }
    if (!verified) return json("unauthorized", 401);
  } catch {
    return json("callback_verification_unavailable", 503);
  }
  let receipt: z.infer<typeof receiptSchema>;
  try {
    receipt = receiptSchema.parse(
      JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(body)),
    );
  } catch {
    return json("invalid_callback", 400);
  }
  try {
    // Signed body.request_id is the queue ID. gateway_request_id may change on retries;
    // the docs do not guarantee the signed request header equals either body field.
    // Discard status, payload and URLs: recovery must query FAL using our credentials.
    const result = await options.recordReceipt({
      ...target.data,
      providerRequestId: receipt.request_id,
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
