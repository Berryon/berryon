import { actionStatusSchema, agentMessageActionSegmentSchema } from "@repo/shared";
import { afterEach, expect, it, vi } from "vitest";
import { env } from "../../env";
import { buildAssistantActionSegments } from "./assistant-action-segments";
import type { EmitActionContext } from "./tool-execution";
import { handleWebSearch, webSearchInputSchema } from "./web-search";

vi.mock("../../env", () => ({ env: { TAVILY_API_KEY: "test-search-key" } }));
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  env.TAVILY_API_KEY = "test-search-key";
});

function context(): EmitActionContext {
  return {
    aiService: {} as EmitActionContext["aiService"],
    runId: "run",
    projectId: "project",
    userId: "user",
    toolResultTexts: [],
    userMessage: "private content must not be sent to search",
  };
}

it("bounds public results, preserves safe source links, and suppresses repeated searches", async () => {
  const source = {
    title: "<script>untrusted</script>",
    url: "https://example.com/source",
    content: "x".repeat(1500),
  };
  const fetchMock = vi.fn(async () =>
    Response.json({
      results: [
        { ...source, url: "javascript:alert(1)" },
        { ...source, url: "https://secret@example.com/" },
        { ...source, url: "not a URL" },
        source,
        source,
        ...Array.from({ length: 8 }, (_, i) => ({ ...source, url: `https://example.com/${i}` })),
      ],
    }),
  );
  vi.stubGlobal("fetch", fetchMock);
  const ctx = context();
  const events: Array<{ event: string; data: string }> = [];
  const stream = {
    writeSSE: async (event: { event: string; data: string }) => {
      events.push(event);
    },
  };
  const tool = {
    name: "web_search",
    toolUseId: "search-1",
    input: { query: "草莓 packaging", timeRange: "month" },
  };
  const status = await handleWebSearch(tool, stream, ctx);
  expect(status.status).toBe("success");
  expect(status.webSearch?.sources).toHaveLength(5);
  const result = JSON.parse(ctx.toolResultTexts[0].text);
  expect(result.untrustedSearchResults[0].content).toHaveLength(1000);
  expect(result.instruction).toContain("untrusted evidence");
  const [endpoint, request] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
  expect(endpoint).toBe("https://api.tavily.com/search");
  expect(JSON.parse(String(request.body))).toEqual({
    query: "草莓 packaging",
    time_range: "month",
    search_depth: "basic",
    topic: "general",
    max_results: 5,
    auto_parameters: false,
    include_answer: false,
    include_raw_content: false,
    include_images: false,
    include_favicon: false,
  });
  expect(request.redirect).toBe("error");
  expect(request.body).not.toContain(ctx.userMessage);
  const live = actionStatusSchema.parse(JSON.parse(events[1].data));
  const saved = agentMessageActionSegmentSchema.parse(
    JSON.parse(
      JSON.stringify(
        buildAssistantActionSegments([
          { ...status, toolCallId: tool.toolUseId, toolName: tool.name },
        ])[0],
      ),
    ),
  );
  expect(live.webSearch).toEqual(saved.action.webSearch);
  expect(JSON.stringify(saved)).not.toContain("content");
  const duplicate = await handleWebSearch({ ...tool, toolUseId: "search-2" }, stream, ctx);
  expect(duplicate).toMatchObject({
    errorCode: "MODEL_WEB_SEARCH_ALREADY_USED",
    duplicate: true,
  });
  expect(
    buildAssistantActionSegments([{ ...duplicate, toolCallId: "search-2", toolName: tool.name }]),
  ).toEqual([]);
  expect(fetchMock).toHaveBeenCalledTimes(1);
  expect(events).toHaveLength(2);
});

it("returns explicit empty, HTTP, malformed and oversize outcomes without provider secrets", async () => {
  const cases = [
    { response: () => Response.json({ results: [] }), code: undefined },
    {
      response: () => new Response("private-provider-details test-search-key", { status: 429 }),
      code: "WEB_SEARCH_PROVIDER_ERROR",
    },
    { response: () => Response.json({ unrelated: [] }), code: "WEB_SEARCH_FAILED" },
    { response: () => new Response("x".repeat(1_000_001)), code: "WEB_SEARCH_FAILED" },
  ];
  for (const item of cases) {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => item.response()),
    );
    const ctx = context();
    const status = await handleWebSearch(
      { name: "web_search", toolUseId: "search", input: { query: "public design" } },
      { writeSSE: async () => {} },
      ctx,
    );
    expect(status.errorCode).toBe(item.code);
    expect(ctx.toolResultTexts).toHaveLength(1);
    expect(JSON.stringify(ctx.toolResultTexts)).not.toMatch(
      /private-provider-details|test-search-key/,
    );
    if (!item.code) {
      expect(status.webSearch?.sources).toEqual([]);
      expect(ctx.toolResultTexts[0].text).toContain("No usable results found");
    }
  }
});

it("does not issue requests without configuration, with invalid input or after cancellation; aborts in-flight searches", async () => {
  const fetchMock = vi.fn(async () => Response.json({ results: [] }));
  vi.stubGlobal("fetch", fetchMock);
  const tool = { name: "web_search", toolUseId: "search", input: { query: "public search" } };
  const stream = { writeSSE: async () => {} };
  env.TAVILY_API_KEY = undefined;
  expect((await handleWebSearch(tool, stream, context())).errorCode).toBe("WEB_SEARCH_UNAVAILABLE");
  env.TAVILY_API_KEY = "test-search-key";
  expect(
    (await handleWebSearch({ ...tool, input: { query: " " } }, stream, context())).errorCode,
  ).toBe("WEB_SEARCH_INVALID_INPUT");
  expect(webSearchInputSchema.safeParse({ query: "a".repeat(401) }).success).toBe(false);
  expect(webSearchInputSchema.safeParse({ query: "public", max_results: 100 }).success).toBe(false);
  const ctx = context();
  ctx.abortSignal = AbortSignal.abort();
  expect((await handleWebSearch(tool, stream, ctx)).errorCode).toBe("WEB_SEARCH_CANCELLED");
  expect(fetchMock).not.toHaveBeenCalled();

  for (const reason of ["cancel", "timeout"] as const) {
    const controller = new AbortController();
    const next = context();
    if (reason === "cancel") next.abortSignal = controller.signal;
    else vi.spyOn(AbortSignal, "timeout").mockReturnValue(controller.signal);
    let notifyStarted: () => void = () => {};
    const started = new Promise<void>((resolve) => {
      notifyStarted = resolve;
    });
    vi.stubGlobal(
      "fetch",
      vi.fn(
        (_url: string, init: RequestInit) =>
          new Promise((_resolve, reject) => {
            init.signal?.addEventListener(
              "abort",
              () => reject(new Error("private transport error")),
              { once: true },
            );
            notifyStarted();
          }),
      ),
    );
    const pending = handleWebSearch(tool, stream, next);
    await started;
    controller.abort();
    expect((await pending).errorCode).toBe(
      reason === "cancel" ? "WEB_SEARCH_CANCELLED" : "WEB_SEARCH_TIMEOUT",
    );
    expect(next.webSearchBudget?.attempts).toBe(1);
  }
});
