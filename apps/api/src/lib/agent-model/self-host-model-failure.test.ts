import { Hono } from "hono";
import { expect, it } from "vitest";
import { LlmNotConfiguredError } from "./llm-provider";
import { selfHostModelFailure } from "./self-host-model-failure";

async function respond(error: unknown) {
  const app = new Hono().get("/", (c) => selfHostModelFailure(c, error));
  const response = await app.request("/");
  const body = (await response.json()) as { error: { code: string; message: string } };
  return { status: response.status, body };
}

it("asks for a chat model key when none is configured", async () => {
  const { status, body } = await respond(new LlmNotConfiguredError("set OPENAI_API_KEY"));
  expect(status).toBe(422);
  expect(body.error.code).toBe("LLM_KEY_REQUIRED");
  expect(body.error.message).not.toContain("OPENAI_API_KEY");
});

it("keeps the reason when a saved provider is blocked", async () => {
  const { status, body } = await respond(new Error("Personal openai base URL is blocked."));
  expect(status).toBe(503);
  expect(body.error.message).toBe("Personal openai base URL is blocked.");
});
