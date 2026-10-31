import { APICallError, type LanguageModelMiddleware } from "ai";

export type AgentImageResolver = (url: string, signal?: AbortSignal) => Promise<string>;

const MAX_REQUEST_BYTES = 48 * 1024 * 1024;
const IMAGE_DATA_PATTERN = /data:image\/[a-z0-9.+-]+;base64,[a-z0-9+/=]*/gi;

export function redactImageDataUrls(message: string): string {
  return message.replace(IMAGE_DATA_PATTERN, "[redacted-image-data]");
}

function safeImageProviderError(error: unknown, responseHeaders?: Record<string, string>): Error {
  const record = isRecord(error) ? error : {};
  const message =
    typeof record.message === "string" ? record.message : "DeepSeek image request failed";
  const headers = isRecord(record.responseHeaders)
    ? record.responseHeaders
    : (responseHeaders ?? {});
  const trace = headers["x-ds-trace-id"];
  let safeHeaders: Record<string, string> | undefined;
  if (typeof trace === "string" && /^[\w.-]{1,128}$/.test(trace)) {
    safeHeaders = { "x-ds-trace-id": trace };
  }
  const statusCode =
    typeof record.statusCode === "number" &&
    Number.isInteger(record.statusCode) &&
    record.statusCode >= 100 &&
    record.statusCode <= 599
      ? record.statusCode
      : undefined;
  if (APICallError.isInstance(error)) {
    let url = "[redacted-url]";
    try {
      const parsed = new URL(error.url);
      if (parsed.protocol === "https:" || parsed.protocol === "http:") {
        url = `${parsed.origin}${parsed.pathname}`;
      }
    } catch {
      // Keep malformed provider URLs out of diagnostics.
    }
    return new APICallError({
      message: redactImageDataUrls(message),
      url,
      requestBodyValues: undefined,
      statusCode,
      responseHeaders: safeHeaders,
      isRetryable: error.isRetryable,
    });
  }
  const safe = new Error(redactImageDataUrls(message));
  if (typeof record.name === "string" && /^[\w.-]{1,80}$/.test(record.name)) {
    safe.name = record.name;
  }
  if (statusCode !== undefined) Object.assign(safe, { statusCode });
  if (safeHeaders) Object.assign(safe, { responseHeaders: safeHeaders });
  if (
    safe.name === "AbortError" &&
    (typeof record.code === "string" || typeof record.code === "number")
  ) {
    Object.assign(safe, { code: record.code });
  }
  return safe;
}

export const inlineImageErrorMiddleware: LanguageModelMiddleware = {
  wrapGenerate: async ({ doGenerate }) => {
    try {
      return await doGenerate();
    } catch (error) {
      throw safeImageProviderError(error);
    }
  },
  wrapStream: async ({ doStream }) => {
    try {
      const result = await doStream();
      const reader = result.stream.getReader();
      return {
        ...result,
        stream: new ReadableStream({
          async pull(controller) {
            try {
              const { value, done } = await reader.read();
              if (done) {
                reader.releaseLock();
                controller.close();
              } else {
                controller.enqueue(
                  value.type === "error"
                    ? {
                        ...value,
                        error: safeImageProviderError(value.error, result.response?.headers),
                      }
                    : value,
                );
              }
            } catch (error) {
              reader.releaseLock();
              controller.error(safeImageProviderError(error, result.response?.headers));
            }
          },
          async cancel(reason) {
            try {
              await reader.cancel(reason);
            } catch (error) {
              throw safeImageProviderError(error);
            } finally {
              reader.releaseLock();
            }
          },
        }),
      };
    } catch (error) {
      throw safeImageProviderError(error);
    }
  },
};

export async function redactInlineImageError(response: Response): Promise<Response> {
  if (response.ok || !response.body) return response;
  let body = await response.text();
  try {
    body = JSON.stringify(JSON.parse(body), (_key, value: unknown) =>
      typeof value === "string" ? redactImageDataUrls(value) : value,
    );
  } catch {
    body = redactImageDataUrls(body);
  }
  const headers = new Headers(response.headers);
  headers.delete("content-length");
  headers.delete("content-encoding");
  return new Response(body, { status: response.status, statusText: response.statusText, headers });
}

export async function buildRemoteImageRetryBody(
  body: string,
  failureBody: string,
  resolveImage: AgentImageResolver,
  signal?: AbortSignal,
): Promise<string | undefined> {
  const failedUrl = /Failed to download image from (https:\/\/[^\s"']+)/i.exec(failureBody)?.[1];
  if (!failedUrl) return;
  const request: unknown = JSON.parse(body);
  if (!isRecord(request)) return;
  const messages = [
    ...(Array.isArray(request.input) ? request.input : []),
    ...(Array.isArray(request.messages) ? request.messages : []),
  ];
  const matches: Array<{ object: Record<string, unknown>; key: "image_url" | "url" }> = [];
  for (const message of messages) {
    if (!isRecord(message)) continue;
    let content = message.content;
    if (message.type === "function_call_output" || message.type === "custom_tool_call_output") {
      content = message.output;
    }
    if (!Array.isArray(content)) continue;
    for (const part of content) {
      if (!isRecord(part)) continue;
      if (part.type === "input_image" && part.image_url === failedUrl) {
        matches.push({ object: part, key: "image_url" });
      }
      if (
        part.type === "image_url" &&
        isRecord(part.image_url) &&
        part.image_url.url === failedUrl
      ) {
        matches.push({ object: part.image_url, key: "url" });
      }
    }
  }
  if (matches.length === 0) return;
  signal?.throwIfAborted();
  const dataUrl = await resolveImage(failedUrl, signal);
  signal?.throwIfAborted();
  for (const match of matches) match.object[match.key] = dataUrl;
  const retryBody = JSON.stringify(request);
  if (Buffer.byteLength(retryBody, "utf8") > MAX_REQUEST_BYTES) {
    throw new Error("Agent inline image request exceeds 48 MiB");
  }
  return retryBody;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
