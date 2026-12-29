import { ERROR_CODES, LLM_KEY_REQUIRED_MESSAGE } from "@repo/shared";
import type { Context } from "hono";
import { desktopModelError } from "../desktop-cloud-client";
import { keyRequiredCode } from "../desktop-cloud-session";
import { err, errors } from "../response";
import { LlmNotConfiguredError } from "./llm-provider";

export function selfHostModelFailure(c: Context, error: unknown) {
  const cloudFailure = desktopModelError(error);
  if (cloudFailure) return err(c, cloudFailure.status, cloudFailure.message, cloudFailure.code);
  if (error instanceof LlmNotConfiguredError || !(error instanceof Error))
    return err(c, 422, LLM_KEY_REQUIRED_MESSAGE, keyRequiredCode(ERROR_CODES.LLM_KEY_REQUIRED));
  return errors.serviceUnavailable(c, error.message);
}
