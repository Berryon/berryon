import { ERROR_CODES } from "@repo/shared";
import { redactImageDataUrls } from "../../lib/agent-model/remote-image-retry";
import { desktopModelError } from "../../lib/desktop-cloud-client";
import { getProviderAccountError } from "../../lib/provider-account-error";
import { isSelfHostMode } from "../../lib/self-host-mode";
import { ImageReferenceCorrectionError } from "./image-reference-recovery";
import { type CopyLanguageHint, chineseCopyFor } from "./response-language";

const REMOTE_IMAGE_FAILURE = /Failed to download image from https:\/\//i;
const URL_PATTERN = /https?:\/\/[^\s"']+/g;

const RESUME_FAILURE_COPY = {
  project_unavailable: ["这个项目已不可用。", "This project is no longer available."],
  pins_unavailable: [
    "带图钉的图片已更改或不可用，请重新放置图钉后再发送。",
    "The pinned image changed or is no longer available. Place the pins again, then send your request.",
  ],
  question_not_saved: [
    "问题未能保存，请重新发送请求。",
    "The question could not be saved. Please send the request again.",
  ],
} as const;

const ACCOUNT_FAILURE_COPY = {
  key: [
    "模型服务商拒绝了你的 API 密钥，请检查后重试。",
    "The model provider rejected your API key. Check it, then try again.",
  ],
  balance: [
    "你的模型服务商账户余额不足，请充值后重试。",
    "Your model provider account is out of credit. Top it up, then try again.",
  ],
} as const;

export function resumeFailureMessage(
  reason: keyof typeof RESUME_FAILURE_COPY,
  language: CopyLanguageHint,
): string {
  const [zh, en] = RESUME_FAILURE_COPY[reason];
  return chineseCopyFor(language) ? zh : en;
}

export function emptyResponseMessage(language: CopyLanguageHint): string {
  return chineseCopyFor(language)
    ? "抱歉，这次没有生成回复，请重试。"
    : "Sorry, I didn't generate a response. Please try again.";
}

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
  const cloudFailure = desktopModelError(input.error);
  if (cloudFailure)
    return {
      code: cloudFailure.code,
      message: cloudFailure.message,
      userMessage: cloudFailure.message,
      retryable: !input.submittedGenerationTask,
      logError: { name: "DesktopCloudError", message: cloudFailure.message },
    };
  const account =
    isSelfHostMode() && !input.timedOut && !input.submittedGenerationTask
      ? getProviderAccountError(input.error)
      : null;
  if (account) {
    const [zh, en] = ACCOUNT_FAILURE_COPY[account];
    return {
      code: account === "key" ? ERROR_CODES.LLM_KEY_REJECTED : ERROR_CODES.LLM_BALANCE_EMPTY,
      message,
      userMessage: isChinese ? zh : en,
      retryable: true,
      logError: { name: "Error", message, ...readProviderErrorMetadata(input.error) },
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
