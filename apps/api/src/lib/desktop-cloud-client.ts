import { randomUUID } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { generationTaskResultSchema, pricingTariffSnapshotSchema } from "@repo/shared";
import { z } from "zod";
import {
  desktopRoute,
  getDesktopCloudSession,
  isDesktopCloud,
  reportDesktopAccountRejected,
  reportDesktopBalanceSpent,
} from "./desktop-cloud-session";

export class DesktopCloudError extends Error {
  constructor(
    readonly code: string,
    readonly status: 401 | 402 | 409 | 422 | 503 = 503,
    readonly transient = false,
  ) {
    super(code);
  }
}
const unreachable = () => new DesktopCloudError("CLOUD_UNREACHABLE", 503, true);
export function cloudError(code: string, status?: number) {
  switch (code) {
    case "DESKTOP_TOKEN_INVALID":
    case "ACCOUNT_BLOCKED":
    case "CLOUD_SIGN_IN_REQUIRED":
      return new DesktopCloudError("CLOUD_SIGN_IN_REQUIRED", 401, true);
    case "INSUFFICIENT_BALANCE":
      return new DesktopCloudError("CLOUD_BALANCE_EMPTY", 402);
    case "DESKTOP_CLOUD_DISABLED":
    case "CLIENT_OUTDATED":
      return new DesktopCloudError("CLOUD_FEATURE_UNAVAILABLE");
    case "DESKTOP_STORAGE_FULL":
    case "MODEL_PROVIDER_UNAVAILABLE":
      return new DesktopCloudError(code, 422);
    case "PRICE_CHANGED":
      if (cache) cache.time = 0;
      return new DesktopCloudError(code, 409);
  }
  if (status === 401 || (status === 403 && !code))
    return new DesktopCloudError("CLOUD_SIGN_IN_REQUIRED", 401, true);
  if (status === 402) return new DesktopCloudError("CLOUD_BALANCE_EMPTY", 402);
  if (status === 429 || (status && status >= 500) || !/^[A-Z][A-Z_0-9]{1,99}$/.test(code))
    return unreachable();
  return new DesktopCloudError(code, 422);
}
const loopbackHosts = ["localhost", "127.0.0.1", "[::1]"];
function isLoopbackCloud() {
  const origin = getDesktopCloudSession()?.apiOrigin ?? "";
  return URL.canParse(origin) && loopbackHosts.includes(new URL(origin).hostname);
}
export function secureCloudUrl(raw: string) {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw unreachable();
  }
  const local =
    url.protocol === "http:" && loopbackHosts.includes(url.hostname) && isLoopbackCloud();
  if ((url.protocol !== "https:" && !local) || url.username || url.password) throw unreachable();
  return url;
}
function credentials(accountId: string | null) {
  const session = getDesktopCloudSession();
  if (!accountId || !session?.token || session.accountId !== accountId)
    throw cloudError("CLOUD_SIGN_IN_REQUIRED");
  const origin = secureCloudUrl(session.apiOrigin).origin;
  return {
    base: `${origin}/api/_cloud/desktop`,
    token: session.token,
    version: session.appVersion,
  };
}
const UPLOAD_CHUNK_BYTES = 64 * 1024;
const UPLOAD_STALL_MS = 60_000;
const UPLOAD_REPLY_MS = 120_000;
const RELAY_STALL_MS = 10_000;
let relayPausedUntil = 0;
const mediaSchema = z.object({ url: z.url() });
const relaySchema = z.object({
  relayUrl: z.string().optional(),
  uploadId: z.string().min(1).optional(),
});
const terminalConfirmErrors = new Set([
  "CLOUD_SIGN_IN_REQUIRED",
  "CLOUD_BALANCE_EMPTY",
  "CLOUD_FEATURE_UNAVAILABLE",
  "DESKTOP_STORAGE_FULL",
  "GENERATION_INPUT_REUPLOAD_REQUIRED",
  "UNSUPPORTED_FILE",
  "UNSUPPORTED_FILE_TYPE",
  "UNSUPPORTED_MEDIA_TYPE",
]);

async function streamUpload<T>(
  bytes: Uint8Array,
  onSent: ((fraction: number) => void) | undefined,
  stallMs: number,
  replyMs: number,
  transfer: (init: {
    body: ReadableStream<Uint8Array>;
    duplex: "half";
    signal: AbortSignal;
  }) => Promise<T>,
) {
  const stalled = new AbortController();
  let timer = setTimeout(() => stalled.abort(), stallMs);
  let sent = 0;
  let finished = false;
  const body = new ReadableStream<Uint8Array>(
    {
      pull(controller) {
        clearTimeout(timer);
        if (finished) return controller.close();
        const done = sent >= bytes.length;
        if (sent > 0 || done) onSent?.(done ? 1 : sent / bytes.length);
        timer = setTimeout(() => stalled.abort(), done ? replyMs : stallMs);
        if (done) return controller.close();
        const chunk = bytes.subarray(sent, sent + UPLOAD_CHUNK_BYTES);
        controller.enqueue(chunk);
        sent += chunk.length;
      },
    },
    { highWaterMark: 0 },
  );
  try {
    onSent?.(0);
    return await transfer({ body, duplex: "half", signal: stalled.signal });
  } finally {
    finished = true;
    clearTimeout(timer);
  }
}

const outputSchema = generationTaskResultSchema.partial({ mediaId: true, mediaType: true }).extend({
  duration: z.number().nullish(),
  resolution: z.string().nullish(),
});
const taskSchema = z.object({
  id: z.string().min(1).max(200),
  status: z
    .enum(["awaiting_submission", "queued", "running", "failed", "cancelled", "succeeded"])
    .optional(),
  results: z.array(outputSchema).nullish(),
  outputs: z.array(outputSchema).nullish(),
  errorCode: z.string().nullish(),
  chargedMicroUsd: z.number().int().nonnegative().nullish(),
});
const tariffsSchema = z.object({
  tariffs: pricingTariffSnapshotSchema.nullable(),
  pricingVersion: z.string().min(1),
});
const failureSchema = z.object({ error: z.object({ code: z.string() }) });
export type CloudTask = z.infer<typeof taskSchema>;
export type CloudOutput = z.infer<typeof outputSchema>;

export function desktopClient(accountId = desktopRoute().accountId, signal?: AbortSignal) {
  const { base } = credentials(accountId);
  async function send(route: string, init: RequestInit, timeout: number | null = 30000) {
    const auth = credentials(accountId);
    if (base !== auth.base) throw cloudError("CLOUD_SIGN_IN_REQUIRED");
    if (/[^\x21-\x7e]/.test(auth.token)) throw cloudError("CLOUD_SIGN_IN_REQUIRED");
    const headers = new Headers(init.headers);
    headers.set("Authorization", `Bearer ${auth.token}`);
    headers.set("X-Berryon-Desktop-Version", auth.version);
    const signals = [timeout && AbortSignal.timeout(timeout), signal, init.signal].filter(
      (s): s is AbortSignal => Boolean(s),
    );
    const response = await fetch(base + route, {
      ...init,
      headers,
      redirect: "error",
      credentials: "omit",
      signal: AbortSignal.any(signals),
    }).catch(() => {
      throw unreachable();
    });
    if (!response.ok) {
      const failure = failureSchema.safeParse(await response.json().catch(() => null));
      const code = failure.data?.error.code ?? "";
      if (code === "DESKTOP_TOKEN_INVALID" || code === "ACCOUNT_BLOCKED")
        reportDesktopAccountRejected();
      throw cloudError(code, response.status);
    }
    return response;
  }
  async function request<T>(
    route: string,
    schema: z.ZodType<T>,
    body?: unknown,
    key?: string,
    timeout?: number,
  ) {
    const response = await send(
      route,
      body === undefined
        ? {}
        : {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              ...(key ? { "Idempotency-Key": key } : {}),
            },
            body: JSON.stringify(body),
          },
      timeout,
    );
    const raw = await response.json().catch(() => null);
    const result = z.object({ success: z.literal(true), data: schema }).safeParse(raw);
    if (!result.success) throw cloudError(failureSchema.safeParse(raw).data?.error.code ?? "");
    return result.data.data as T;
  }
  async function uploadViaRelay(
    data: Buffer,
    type: string,
    name: string,
    onSent?: (fraction: number) => void,
  ) {
    if (Date.now() < relayPausedUntil) return;
    const target = await request("/media/relay", relaySchema, {
      name,
      type,
      size: data.length,
    }).catch((error) => {
      if (error instanceof DesktopCloudError && error.status === 401) throw error;
    });
    signal?.throwIfAborted();
    if (!target?.relayUrl || !target.uploadId) return;
    try {
      const url = secureCloudUrl(target.relayUrl);
      if (url.protocol !== "https:") throw unreachable();
      const replyMs = Math.min(90_000, 15_000 + data.length / 100);
      await streamUpload(data, onSent, RELAY_STALL_MS, replyMs, async (init) => {
        const response = await fetch(url.href, {
          ...init,
          method: "PUT",
          headers: { "Content-Type": type, "Content-Length": String(data.length) },
          redirect: "error",
          credentials: "omit",
          signal: signal ? AbortSignal.any([signal, init.signal]) : init.signal,
        });
        await response.body?.cancel();
        if (!response.ok) throw unreachable();
      });
    } catch {
      signal?.throwIfAborted();
      relayPausedUntil = Date.now() + 10 * 60_000;
      return;
    }
    signal?.throwIfAborted();
    try {
      const media = await request(
        "/media/relay/confirm",
        mediaSchema,
        { uploadId: target.uploadId, name, type },
        undefined,
        UPLOAD_REPLY_MS,
      );
      return secureCloudUrl(media.url).href;
    } catch (error) {
      if (error instanceof DesktopCloudError && terminalConfirmErrors.has(error.code)) throw error;
    }
  }
  const llmFetch: typeof fetch = async (_input, init) => {
    try {
      const response = await send(
        "/llm/v1/chat/completions",
        {
          method: "POST",
          body: init?.body,
          signal: init?.signal,
          headers: { "Content-Type": "application/json", "X-Request-Id": randomUUID() },
        },
        180000,
      );
      const spent = new TransformStream({
        flush: reportDesktopBalanceSpent,
        cancel: reportDesktopBalanceSpent,
      });
      return new Response(response.body?.pipeThrough(spent), response);
    } catch (error) {
      const e = error instanceof DesktopCloudError ? error : unreachable();
      return Response.json(
        { error: { message: e.code, code: e.code, type: "desktop_cloud" } },
        { status: e.status },
      );
    }
  };
  return {
    llmFetch,
    llmBase: `${base}/llm/v1`,
    tariffs: () => request("/pricing-tariffs?catalog=1", tariffsSchema),
    async upload(data: Buffer, mime: string, name: string, onSent?: (fraction: number) => void) {
      signal?.throwIfAborted();
      const pausedBefore = relayPausedUntil;
      const url = await uploadViaRelay(data, mime, name, onSent);
      signal?.throwIfAborted();
      if (url) return url;
      const form = new FormData();
      form.append("file", new Blob([new Uint8Array(data)], { type: mime }), name);
      const encoded = new Response(form);
      const type = encoded.headers.get("content-type") ?? "";
      const bytes = new Uint8Array(await encoded.arrayBuffer());
      signal?.throwIfAborted();
      return streamUpload(bytes, onSent, UPLOAD_STALL_MS, UPLOAD_REPLY_MS, async (init) => {
        const response = await send(
          "/media",
          { ...init, method: "POST", headers: { "Content-Type": type } },
          null,
        );
        const reply = z
          .object({ success: z.literal(true), data: mediaSchema })
          .safeParse(await response.json().catch(() => null));
        if (!reply.success) throw unreachable();
        return secureCloudUrl(reply.data.data.url).href;
      }).catch((error) => {
        if (!signal?.aborted && error instanceof DesktopCloudError && error.status === 503)
          relayPausedUntil = pausedBefore;
        throw error;
      });
    },
    async submit(
      body: { type: string; request: unknown; metadata?: unknown; approvedMicroUsd: number },
      key: string,
    ) {
      return (await request("/tasks", z.object({ task: taskSchema }), body, key)).task;
    },
    async status(id: string) {
      const { tasks } = await request("/tasks/status", z.object({ tasks: z.array(taskSchema) }), {
        ids: [id],
      });
      const task = tasks.find((t) => t.id === id);
      if (!task?.status) throw unreachable();
      return task;
    },
    async cancel(id: string) {
      if (id === "." || id === "..") throw unreachable();
      await request(`/tasks/${encodeURIComponent(id)}/cancel`, z.unknown(), {});
    },
  };
}

let cache: { base: string; time: number; value: z.infer<typeof tariffsSchema> } | undefined;
export async function desktopTariffs() {
  const client = desktopClient();
  const base = client.llmBase;
  if (cache?.base === base && Date.now() - cache.time < 60000) return cache.value;
  const dir = process.env.PGLITE_DATA_DIR;
  const file = dir && path.join(path.dirname(dir), "desktop-tariffs.json");
  try {
    const value = await client.tariffs();
    cache = { base, time: Date.now(), value };
    if (file) await writeFile(file, JSON.stringify(cache)).catch(() => undefined);
    return value;
  } catch (error) {
    if (!(error instanceof DesktopCloudError && error.code === "CLOUD_UNREACHABLE")) throw error;
    if (cache?.base === base) return cache.value;
    if (file) {
      const saved = await readFile(file, "utf8")
        .then((s) => JSON.parse(s))
        .catch(() => null);
      if (saved?.base === base) {
        const parsed = tariffsSchema.safeParse(saved.value);
        if (parsed.success) return parsed.data;
      }
    }
    throw error;
  }
}

export function desktopModelError(error: unknown) {
  if (error instanceof DesktopCloudError) return error;
  if (!isDesktopCloud()) return null;
  const message = error instanceof Error ? error.message : "";
  const code = message.match(
    /\bCLOUD_(SIGN_IN_REQUIRED|BALANCE_EMPTY|UNREACHABLE|FEATURE_UNAVAILABLE)\b/,
  )?.[0];
  if (code === "CLOUD_BALANCE_EMPTY") return new DesktopCloudError(code, 402);
  if (code === "CLOUD_FEATURE_UNAVAILABLE") return new DesktopCloudError(code);
  if (code === "CLOUD_SIGN_IN_REQUIRED") return cloudError(code);
  return code ? unreachable() : null;
}
