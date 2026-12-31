export interface UploadTarget {
  uploadUrl: string;
  relayUrl?: string;
}

export interface PutUploadOptions {
  contentType: string;
  signal?: AbortSignal;
  onSent?: (share: number) => void;
}

export type RelayFailure = "stalled" | "network" | "status";

export interface UploadTransfer {
  kind: "image" | "video" | "audio" | "document";
  bytes: number;
  route: "relay" | "direct";
  outcome: "ok" | "failed";
  durationMs: number;
  relayFailure?: RelayFailure;
}

interface SendOptions extends PutUploadOptions {
  stallMs?: number;
  replyMs?: number;
}

export interface UploadReply {
  ok: boolean;
  status: number;
}

type Send = (url: string, body: Blob, options: SendOptions) => Promise<UploadReply>;

class UploadStalledError extends TypeError {
  constructor() {
    super("Failed to fetch");
  }
}

const RELAY_STALL_MS = 10_000;
const RELAY_PAUSE_MS = 10 * 60_000;
const MAX_RELAY_UPLOADS = 4;
const REPLY_BASE_MS = 15_000;
const REPLY_MAX_MS = 90_000;
const SLOWEST_BYTES_PER_MS = 100;

const replyLimit = (bytes: number) =>
  Math.min(REPLY_MAX_MS, REPLY_BASE_MS + bytes / SLOWEST_BYTES_PER_MS);

export const sendWithXhr: Send = (url, body, { contentType, signal, onSent, stallMs, replyMs }) =>
  new Promise((resolve, reject) => {
    signal?.throwIfAborted();
    const request = new XMLHttpRequest();
    let timer: ReturnType<typeof setTimeout> | undefined;
    let sent = 0;
    const expectWithin = (ms?: number) => {
      clearTimeout(timer);
      if (ms === undefined) return;
      timer = setTimeout(() => {
        reject(new UploadStalledError());
        request.abort();
      }, ms);
    };
    const abort = () => request.abort();
    const cleanUp = () => {
      clearTimeout(timer);
      signal?.removeEventListener("abort", abort);
    };
    request.open("PUT", url);
    request.setRequestHeader("Content-Type", contentType);
    request.upload.onprogress = ({ lengthComputable, loaded, total }) => {
      if (loaded <= sent) return;
      sent = loaded;
      expectWithin(stallMs);
      if (lengthComputable && total > 0) onSent?.(Math.min(1, loaded / total));
    };
    request.upload.onload = () => {
      expectWithin(replyMs);
      onSent?.(1);
    };
    request.onload = () =>
      resolve({ ok: request.status >= 200 && request.status < 300, status: request.status });
    request.onerror = () => reject(new TypeError("Failed to fetch"));
    request.onabort = () => reject(new DOMException("Upload aborted", "AbortError"));
    request.onloadend = cleanUp;
    signal?.addEventListener("abort", abort, { once: true });
    expectWithin(stallMs);
    try {
      request.send(body);
    } catch (error) {
      cleanUp();
      reject(error);
    }
  });

const sendWithFetch: Send = async (url, body, { contentType, signal, onSent }) => {
  const reply = await fetch(url, {
    method: "PUT",
    body,
    headers: { "Content-Type": contentType },
    signal,
  });
  if (reply.ok) onSent?.(1);
  return reply;
};

const sendUpload: Send = (...args) =>
  typeof XMLHttpRequest === "undefined" ? sendWithFetch(...args) : sendWithXhr(...args);

function transferKind(contentType: string): UploadTransfer["kind"] {
  const kind = contentType.split("/")[0];
  return kind === "image" || kind === "video" || kind === "audio" ? kind : "document";
}

export function createPutUpload(deps: {
  send: Send;
  report: (transfer: UploadTransfer) => void;
  now: () => number;
}) {
  let relayPausedUntil = 0;
  let active = 0;
  const waiting: (() => void)[] = [];

  const release = () => {
    const next = waiting.shift();
    if (next) next();
    else active -= 1;
  };
  const acquire = (signal?: AbortSignal) => {
    if (active < MAX_RELAY_UPLOADS) {
      active += 1;
      return Promise.resolve();
    }
    return new Promise<void>((resolve, reject) => {
      const abort = () => {
        waiting.splice(waiting.indexOf(start), 1);
        reject(signal?.reason);
      };
      const start = () => {
        signal?.removeEventListener("abort", abort);
        resolve();
      };
      waiting.push(start);
      signal?.addEventListener("abort", abort, { once: true });
    });
  };

  async function sendToRelay(
    url: string,
    body: Blob,
    options: PutUploadOptions,
    onStart: () => void,
  ) {
    await acquire(options.signal);
    try {
      options.signal?.throwIfAborted();
      onStart();
      if (deps.now() < relayPausedUntil) return { reply: undefined, failure: undefined };
      const reply = await deps.send(url, body, {
        ...options,
        stallMs: RELAY_STALL_MS,
        replyMs: replyLimit(body.size),
      });
      options.signal?.throwIfAborted();
      if (reply.ok) return { reply, failure: undefined };
      relayPausedUntil = deps.now() + RELAY_PAUSE_MS;
      return { reply: undefined, failure: "status" as const };
    } catch (error) {
      if (options.signal?.aborted) throw error;
      relayPausedUntil = deps.now() + RELAY_PAUSE_MS;
      const failure: RelayFailure = error instanceof UploadStalledError ? "stalled" : "network";
      return { reply: undefined, failure };
    } finally {
      release();
    }
  }

  async function transfer(
    { uploadUrl, relayUrl }: Partial<UploadTarget>,
    body: Blob,
    options: PutUploadOptions,
  ): Promise<UploadReply | undefined> {
    let startedAt = deps.now();
    let relayFailure: RelayFailure | undefined;
    const report = (route: UploadTransfer["route"], ok: boolean) => {
      if (!relayUrl) return;
      deps.report({
        kind: transferKind(options.contentType),
        bytes: body.size,
        route,
        outcome: ok ? "ok" : "failed",
        durationMs: Math.max(0, Math.round(deps.now() - startedAt)),
        ...(relayFailure ? { relayFailure } : {}),
      });
    };

    options.signal?.throwIfAborted();
    if (relayUrl && deps.now() >= relayPausedUntil) {
      const { reply, failure } = await sendToRelay(relayUrl, body, options, () => {
        startedAt = deps.now();
      });
      if (reply) {
        report("relay", true);
        return reply;
      }
      relayFailure = failure;
      if (uploadUrl !== undefined) options.onSent?.(0);
    }
    if (uploadUrl === undefined) return;
    try {
      const reply = await deps.send(uploadUrl, body, options);
      report("direct", reply.ok);
      return reply;
    } catch (error) {
      if (options.signal?.aborted) throw error;
      if (relayFailure === "network" || relayFailure === "stalled") relayPausedUntil = 0;
      report("direct", false);
      throw error;
    }
  }

  const putUpload = (target: UploadTarget, body: Blob, options: PutUploadOptions) =>
    transfer(target, body, options) as Promise<UploadReply>;
  const putRelayOnly = async (relayUrl: string, body: Blob, options: PutUploadOptions) =>
    Boolean(await transfer({ relayUrl }, body, options));
  return Object.assign(putUpload, { putRelayOnly });
}

export const putUpload = createPutUpload({
  send: sendUpload,
  report: (transfer) => {
    void import("./upload-transfer-report").then(
      ({ reportUploadTransfer }) => reportUploadTransfer(transfer),
      () => undefined,
    );
  },
  now: Date.now,
});
export const { putRelayOnly } = putUpload;
