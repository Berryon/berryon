import { addAbortSignal, type Readable } from "node:stream";
import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { isDesktopMode } from "./desktop-security";
import { isLocalStorageDriver } from "./local-storage";
import { parseCountry } from "./network-risk";
import { readS3Bytes, uploadStreamToR2 } from "./r2";

type Relay = { bucket: string; read: S3Client; write: S3Client };
let cached: { fingerprint: string; relay: Relay } | undefined;
let warned = false;

export function getUploadRelay(): Relay | undefined {
  if (isDesktopMode() || isLocalStorageDriver()) return;
  const endpoint = process.env.UPLOAD_RELAY_ENDPOINT?.trim();
  const readEndpoint = process.env.UPLOAD_RELAY_READ_ENDPOINT?.trim() || endpoint;
  const bucket = process.env.UPLOAD_RELAY_BUCKET?.trim();
  const region = process.env.UPLOAD_RELAY_REGION?.trim();
  const accessKeyId = process.env.UPLOAD_RELAY_ACCESS_KEY_ID?.trim();
  const secretAccessKey = process.env.UPLOAD_RELAY_SECRET_ACCESS_KEY?.trim();
  if (!endpoint || !readEndpoint || !bucket || !region || !accessKeyId || !secretAccessKey) {
    if (
      !warned &&
      (endpoint || readEndpoint || bucket || region || accessKeyId || secretAccessKey)
    ) {
      warned = true;
      console.warn("Upload relay disabled because its configuration is incomplete");
    }
    return;
  }
  const fingerprint = JSON.stringify([
    endpoint,
    readEndpoint,
    bucket,
    region,
    accessKeyId,
    secretAccessKey,
  ]);
  if (cached?.fingerprint === fingerprint) return cached.relay;
  const client = (endpoint: string) =>
    new S3Client({
      endpoint,
      region,
      credentials: { accessKeyId, secretAccessKey },
      requestChecksumCalculation: "WHEN_REQUIRED",
      responseChecksumValidation: "WHEN_REQUIRED",
    });
  const write = client(endpoint);
  const read = readEndpoint === endpoint ? write : client(readEndpoint);
  cached = { fingerprint, relay: { bucket, read, write } };
  return cached.relay;
}

export function uploadAudience(headers: Headers) {
  return {
    country: parseCountry(headers),
    prefersChinese: /(?:^|,)\s*zh(?:-|\s*[,;]|\s*$)/i.test(headers.get("accept-language") ?? ""),
  };
}

function target(relay: Relay, key: string) {
  return { Bucket: relay.bucket, Key: `uploads/${key}` };
}

export async function presignRelay(
  headers: Headers,
  key: string,
  contentType: string,
  size: number,
  expiresIn: number,
): Promise<{ relayUrl?: string }> {
  try {
    const relay = getUploadRelay();
    const audience = process.env.UPLOAD_RELAY_AUDIENCE || "all";
    if (
      !relay ||
      audience === "off" ||
      size > Number(process.env.UPLOAD_RELAY_MAX_BYTES || 100 * 1024 * 1024)
    )
      return {};
    if (audience === "zh") {
      const { country, prefersChinese } = uploadAudience(headers);
      if (!prefersChinese && country !== "CN") return {};
    }
    const command = new PutObjectCommand({
      ...target(relay, key),
      ContentType: contentType,
      ContentLength: size,
    });
    return {
      relayUrl: await getSignedUrl(relay.write, command, {
        expiresIn,
        signableHeaders: new Set(["content-type"]),
      }),
    };
  } catch {
    console.warn("Upload relay signing failed");
    return {};
  }
}

async function relaySize(relay: Relay, key: string) {
  try {
    const head = await relay.read.send(new HeadObjectCommand(target(relay, key)), {
      abortSignal: AbortSignal.timeout(30_000),
    });
    return head.ContentLength ?? 0;
  } catch (error) {
    if ((error as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode === 404)
      return null;
    throw new Error("Upload relay inspection failed");
  }
}

export async function deleteRelayObject(key: string) {
  try {
    const relay = getUploadRelay();
    if (relay)
      await relay.read.send(new DeleteObjectCommand(target(relay, key)), {
        abortSignal: AbortSignal.timeout(5_000),
      });
  } catch {
    console.warn("Upload relay cleanup failed");
  }
}

export async function readRelayBytes(key: string, maxBytes: number) {
  const relay = getUploadRelay();
  if (!relay) return null;
  const size = await relaySize(relay, key);
  if (!size || size > maxBytes) return null;
  try {
    const bytes = await readS3Bytes(relay.read, relay.bucket, target(relay, key).Key, maxBytes);
    return bytes.length === size ? bytes : null;
  } catch {
    throw new Error("Upload relay read failed");
  }
}

type Transfer = { key: string; contentType: string; size: number };

async function importViaRuntime(relay: Relay, transfer: Transfer) {
  const url = process.env.GENERATION_RUNTIME_URL?.trim();
  const token = process.env.GENERATION_RUNTIME_SERVICE_TOKEN?.trim();
  if (!url || !token) return false;
  try {
    const sourceUrl = await getSignedUrl(
      relay.read,
      new GetObjectCommand(target(relay, transfer.key)),
      { expiresIn: 600 },
    );
    const response = await fetch(`${url.replace(/\/+$/, "")}/internal/relay-import`, {
      method: "POST",
      redirect: "error",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: JSON.stringify({ sourceUrl, ...transfer }),
      signal: AbortSignal.timeout(45_000),
    });
    if (response.status !== 200) {
      await response.body?.cancel();
      return false;
    }
    const result = (await response.json()) as { ok?: unknown; size?: unknown };
    return result.ok === true && result.size === transfer.size;
  } catch {
    return false;
  }
}

let available = 2;
const waiting: Array<() => void> = [];

async function streamToPrimary(relay: Relay, { key, contentType, size }: Transfer) {
  if (available) available--;
  else await new Promise<void>((resolve) => waiting.push(resolve));
  let body: Readable | undefined;
  try {
    const abortSignal = AbortSignal.timeout(180_000);
    const object = await relay.read.send(new GetObjectCommand(target(relay, key)), { abortSignal });
    body = object.Body as Readable | undefined;
    if (!body || object.ContentLength !== size) throw new Error("Upload relay size mismatch");
    addAbortSignal(abortSignal, body);
    return await uploadStreamToR2(key, body, contentType, size, abortSignal);
  } catch {
    throw new Error("Upload relay transfer failed");
  } finally {
    body?.destroy();
    const next = waiting.shift();
    if (next) next();
    else available++;
  }
}

export async function moveRelayObject(
  relay: Relay,
  key: string,
  contentType: string,
  fileSize: number,
  maxBytes: number,
) {
  const size = await relaySize(relay, key);
  if (size === null) return "missing";
  if (size <= 0 || size !== fileSize || size > maxBytes) return "invalid";
  const transfer = { key, contentType, size };
  const created =
    (await importViaRuntime(relay, transfer)) || (await streamToPrimary(relay, transfer));
  return created ? "created" : "existing";
}
