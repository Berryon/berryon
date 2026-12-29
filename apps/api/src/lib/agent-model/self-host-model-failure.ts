import { ERROR_CODES, LLM_KEY_REQUIRED_MESSAGE } from "@repo/shared";
import type { Context } from "hono";
import { err, errors } from "../response";
import { LlmNotConfiguredError } from "./llm-provider";

export function selfHostModelFailure(c: Context, error: unknown) {
  if (error instanceof LlmNotConfiguredError || !(error instanceof Error))
    return err(c, 422, LLM_KEY_REQUIRED_MESSAGE, ERROR_CODES.LLM_KEY_REQUIRED);
  return errors.serviceUnavailable(c, error.message);
}
