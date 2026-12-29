import { afterEach, expect, it, vi } from "vitest";
import { getByokOverridesForUser } from "../byok-store";
import { setDesktopCloudSession } from "../desktop-cloud-session";
import {
  getActiveApimartCredentials,
  getActiveFalApiKey,
  getFalClient,
} from "../media-byok-context";
import { createAgentModelAdapter } from "./factory";
import { resolveLlmProvider } from "./llm-provider";
import { createMastraModel, DEFAULT_AGENT_V2_MODEL } from "./mastra-model";

afterEach(() => {
  setDesktopCloudSession(null);
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});
it("streams chat through Cloud with inline local images, even with provider keys configured", async () => {
  vi.stubEnv("DESKTOP_MODE", "true");
  vi.stubEnv("SELF_HOST_MODE", "true");
  vi.stubEnv("S3_PUBLIC_URL", "http://127.0.0.1:4100/media");
  vi.stubEnv("FAL_KEY", "personal");
  vi.stubEnv("APIMART_API_KEY", "personal");
  const apiOrigin = "https://cloud.test";
  const env = { DEEPSEEK_MODEL: "other", ANTHROPIC_MODEL: "other", OPENAI_API_KEY: "personal" };
  const session = {
    apiOrigin,
    token: "secret",
    accountId: "a",
    aiSource: "cloud" as const,
    appVersion: "1",
  };
  setDesktopCloudSession(session);
  const calls: string[] = [];
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    calls.push(url);
    expect(url).toBe(`${apiOrigin}/api/_cloud/desktop/llm/v1/chat/completions`);
    const headers = new Headers(init.headers);
    expect(headers.get("X-Request-Id")).toBeTruthy();
    expect(headers.get("Authorization")).toBe("Bearer secret");
    expect(headers.get("X-Berryon-Desktop-Version")).toBe("1");
    const body = JSON.parse(String(init.body));
    expect(body.model).toBe("berryon-agent");
    expect(JSON.stringify(body)).not.toContain("127.0.0.1");
    const chunk = { id: "a", object: "chat.completion.chunk", created: 10, model: body.model };
    return new Response(
      `${[
        { delta: { role: "assistant", content: "ok" }, finish_reason: null },
        { delta: {}, finish_reason: "stop" },
      ]
        .map((c) => `data: ${JSON.stringify({ ...chunk, choices: [{ index: 0, ...c }] })}\n\n`)
        .join("")}data: [DONE]\n\n`,
      { headers: { "content-type": "text/event-stream" } },
    );
  });
  expect(await getByokOverridesForUser("local")).toBeUndefined();
  expect(getActiveFalApiKey()).toBeUndefined();
  expect(getActiveApimartCredentials().apiKey).toBeUndefined();
  expect(() => getFalClient()).toThrow("CLOUD_FEATURE_UNAVAILABLE");
  const resolver = vi.fn(async () => "data:image/png;base64,QUJD");
  const adapter = createAgentModelAdapter(env, { openaiApiKey: "personal" }, resolver);
  const sessionModel = adapter.createSession({
    system: [],
    tools: [],
    initialMessages: [
      {
        role: "user",
        content: [{ type: "image", url: "http://127.0.0.1:4100/media/users/u1/a.png" }],
      },
    ],
    maxOutputTokens: 100,
    disableParallelToolCalls: false,
  });
  expect((await sessionModel.streamTurn({}).final()).finishReason).toBe("stop");
  expect(resolver).toHaveBeenCalled();
  const model = createMastraModel(DEFAULT_AGENT_V2_MODEL, env);
  expect(model.identity.model).toBe("berryon-agent");
  const response = await model.model.doStream({
    prompt: [{ role: "user", content: [{ type: "text", text: "Hello" }] }],
  });
  await response.stream.pipeTo(new WritableStream());
  expect(calls).toHaveLength(2);
  setDesktopCloudSession({ ...session, aiSource: null });
  expect(resolveLlmProvider(env)).toBeNull();
  setDesktopCloudSession({ ...session, aiSource: "byok" });
  expect(resolveLlmProvider(env)?.source).toBe("env");
  expect(resolveLlmProvider(env, { openaiApiKey: "own" })?.source).toBe("byok");
});
