import { redactImageDataUrls } from "../../lib/agent-model/remote-image-retry";

import { ImageReferenceCorrectionError } from "./image-reference-recovery";
import { type CopyLanguageHint, chineseCopyFor } from "./response-language";

const REMOTE_IMAGE_FAILURE = /Failed to download image from https:\/\//i;
const URL_PATTERN = /https?:\/\/[^\s"']+/g;

interface RuntimeFailureInput {
  error: unknown;
  timedOut: boolean;
  timeoutMs: number;
  userMessage: CopyLanguageHint;
  submittedGenerationTask: boolean;
}

export function buildAgentRuntimeFailure(input: RuntimeFailureInput) {
  const rawMessage = input.error instanceof Error ? input.error.message : "Unknown error";
  const message = input.timedOut
    ? `Agent V2 request timed out after ${input.timeoutMs}ms`
    : sanitizeDiagnosticMessage(rawMessage);
  const isChinese = chineseCopyFor(input.userMessage);
  if (!input.timedOut && input.error instanceof ImageReferenceCorrectionError) {
    return {
      code: input.error.code,
      message,
      userMessage: message,
      retryable: input.error.retryable,
      logError: { name: input.error.name, message },
    };
  }
  const remoteImageFailure = REMOTE_IMAGE_FAILURE.test(rawMessage);
  const code = input.timedOut
    ? "AGENT_RUNTIME_TIMEOUT"
    : remoteImageFailure
      ? "REMOTE_IMAGE_FETCH_FAILED"
      : rawMessage.startsWith("Agent V2 protocol violation")
        ? "AGENT_PROTOCOL_VIOLATION"
        : "AGENT_RUNTIME_FAILED";
  const userMessage = remoteImageFailure
    ? buildRemoteImageUserMessage(isChinese, input.submittedGenerationTask)
    : input.submittedGenerationTask
      ? isChinese
        ? "生成任务已提交，但助手回复中断了。请先在画布或任务中心查看进度，避免重复提交。"
        : "Generation was submitted, but the reply was interrupted. Check the canvas or Task Center before submitting again."
      : isChinese
        ? "这次没有完成，请重试。"
        : "I couldn't complete that request. Please try again.";

  return {
    code,
    message,
    retryable: !input.submittedGenerationTask,
    userMessage,
    logError: {
      name: input.error instanceof Error ? input.error.name : "Error",
      message,
      ...readProviderErrorMetadata(input.error),
    },
  };
}

function buildRemoteImageUserMessage(isChinese: boolean, submitted: boolean) {
  if (submitted) {
    return isChinese
      ? "图片生成已经提交，但参考图读取遇到临时问题。任务仍会继续，可在画布或任务中心查看结果。"
      : "The image task was submitted, but the reference image could not be read temporarily. The task will continue; check the canvas or Task Center for the result.";
  }
  return isChinese
    ? "参考图片暂时无法读取，请重试。"
    : "The reference image could not be read temporarily. Please try again.";
}

function sanitizeDiagnosticMessage(message: string) {
  return redactImageDataUrls(message).replace(URL_PATTERN, (value) => {
    try {
      return `${new URL(value).origin}/[redacted]`;
    } catch {
      return "[redacted-url]";
    }
  });
}

function readProviderErrorMetadata(error: unknown) {
  if (!error || typeof error !== "object") return {};
  const record = error as Record<string, unknown>;
  const headers =
    record.responseHeaders && typeof record.responseHeaders === "object"
      ? (record.responseHeaders as Record<string, unknown>)
      : {};
  return {
    ...(typeof record.statusCode === "number" ? { statusCode: record.statusCode } : {}),
    ...(typeof headers["x-ds-trace-id"] === "string"
      ? { providerTraceId: headers["x-ds-trace-id"] }
      : {}),
  };
}
