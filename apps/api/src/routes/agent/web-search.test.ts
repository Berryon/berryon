import { actionStatusSchema, agentMessageActionSegmentSchema } from "@repo/shared";
import { afterEach, expect, it, vi } from "vitest";
import { env } from "../../env";
import { buildAssistantActionSegments } from "./assistant-action-segments";
import type { EmitActionContext } from "./tool-execution";
import { handleWebSearch, webSearchInputSchema } from "./web-search";

vi.mock("../../env", () => ({ env: { DEEPSEEK_API_KEY: "test-search-key" } }));
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  env.DEEPSEEK_API_KEY = "test-search-key";
  env.DEEPSEEK_BASE_URL = undefined;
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
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-10-17T01:00:00Z"));
  const source = {
    title: "<script>untrusted</script>",
    url: "https://example.com/source",
    summary: "x".repeat(1500),
    snippet: "fallback snippet",
    content: "full page must not be returned",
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
  expect(endpoint).toBe("https://api.deepseek.com/v1/tools/search");
  expect(JSON.parse(String(request.body))).toEqual({
    query: "草莓 packaging after:2026-09-17",
    count: 5,
    need_content: false,
  });
  expect(request.headers).toEqual({
    Authorization: "Bearer test-search-key",
    "Content-Type": "application/json",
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
      response: () => new Response("private-provider-details test-search-key", { status: 402 }),
      code: "WEB_SEARCH_BALANCE_REQUIRED",
    },
    {
      response: () => new Response("private-provider-details test-search-key", { status: 403 }),
      code: "WEB_SEARCH_BLOCKED",
    },
    {
      response: () => new Response("private-provider-details test-search-key", { status: 404 }),
      code: "WEB_SEARCH_NO_CONTENT",
    },
    {
      response: () => new Response("private-provider-details test-search-key", { status: 429 }),
      code: "WEB_SEARCH_RATE_LIMITED",
    },
    {
      response: () => new Response("private-provider-details test-search-key", { status: 500 }),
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
  env.DEEPSEEK_API_KEY = undefined;
  expect((await handleWebSearch(tool, stream, context())).errorCode).toBe("WEB_SEARCH_UNAVAILABLE");
  env.DEEPSEEK_API_KEY = "test-search-key";
  env.DEEPSEEK_BASE_URL = "https://deepseek.example/v1";
  expect((await handleWebSearch(tool, stream, context())).errorCode).toBe("WEB_SEARCH_UNAVAILABLE");
  env.DEEPSEEK_BASE_URL = undefined;
  expect(
    (await handleWebSearch({ ...tool, input: { query: " " } }, stream, context())).errorCode,
  ).toBe("WEB_SEARCH_INVALID_INPUT");
  expect(webSearchInputSchema.safeParse({ query: "a".repeat(129) }).success).toBe(false);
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

it("uses summary with snippet fallback and ignores records without usable excerpts", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () =>
      Response.json({
        results: [
          {
            title: "Summary",
            url: "https://example.com/summary",
            summary: " summary ",
            snippet: "other",
            content: "",
          },
          {
            title: "Snippet",
            url: "https://example.com/snippet",
            summary: " ",
            snippet: " fallback ",
            content: "",
          },
          {
            title: "No excerpt",
            url: "https://example.com/empty",
            content: "unexpected full page",
          },
        ],
      }),
    ),
  );
  const ctx = context();
  const status = await handleWebSearch(
    { name: "web_search", toolUseId: "search", input: { query: "public" } },
    { writeSSE: async () => {} },
    ctx,
  );
  expect(status.webSearch?.sources).toHaveLength(2);
  expect(JSON.parse(ctx.toolResultTexts[0].text).untrustedSearchResults).toEqual([
    { title: "Summary", url: "https://example.com/summary", content: "summary" },
    { title: "Snippet", url: "https://example.com/snippet", content: "fallback" },
  ]);
});

it("preserves the complete Unicode query and UTC recency operator within the provider limit", async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-10-17T00:01:00Z"));
  const fetchMock = vi.fn(async () => Response.json({ results: [] }));
  vi.stubGlobal("fetch", fetchMock);
  const stream = { writeSSE: async () => {} };
  const cases = [
    { input: { query: "🫐".repeat(128) }, query: "🫐".repeat(128) },
    ...(
      [
        ["day", "2026-10-16"],
        ["week", "2026-10-10"],
        ["month", "2026-09-17"],
        ["year", "2025-10-17"],
      ] as const
    ).map(([timeRange, after]) => ({
      input: { query: `${"草".repeat(110)}🫐`, timeRange },
      query: `${"草".repeat(110)}🫐 after:${after}`,
    })),
  ];
  for (const item of cases) {
    expect(webSearchInputSchema.safeParse(item.input).success).toBe(true);
    const status = await handleWebSearch(
      { name: "web_search", toolUseId: "search", input: item.input },
      stream,
      context(),
    );
    expect(status.status).toBe("success");
    const request = fetchMock.mock.calls.at(-1) as unknown as [string, RequestInit];
    expect(JSON.parse(String(request[1].body)).query).toBe(item.query);
    expect([...item.query]).toHaveLength(128);
  }
  fetchMock.mockClear();
  for (const input of [
    { query: "🫐".repeat(129) },
    { query: "🫐".repeat(112), timeRange: "day" },
  ]) {
    const ctx = context();
    const status = await handleWebSearch(
      { name: "web_search", toolUseId: "search", input },
      stream,
      ctx,
    );
    expect(status.errorCode).toBe("WEB_SEARCH_INVALID_INPUT");
    expect(ctx.webSearchBudget?.attempts).toBe(0);
    expect(ctx.toolResultTexts[0].text).toContain("111 with timeRange");
  }
  expect(fetchMock).not.toHaveBeenCalled();
});

it("reserves the shared budget before parallel calls and keeps failed attempts spent", async () => {
  const fetchMock = vi.fn(async () => new Response("private-provider-details", { status: 500 }));
  vi.stubGlobal("fetch", fetchMock);
  const first = context();
  first.webSearchBudget = { attempts: 0 };
  const second = { ...first, toolResultTexts: [] };
  const tool = { name: "web_search", toolUseId: "search", input: { query: "public" } };
  const statuses = await Promise.all([
    handleWebSearch(tool, { writeSSE: async () => {} }, first),
    handleWebSearch({ ...tool, toolUseId: "parallel" }, { writeSSE: async () => {} }, second),
  ]);
  expect(statuses[0].errorCode).toBe("WEB_SEARCH_PROVIDER_ERROR");
  expect(statuses[1].errorCode).toBe("MODEL_WEB_SEARCH_ALREADY_USED");
  expect(first.webSearchBudget.attempts).toBe(1);
  expect(fetchMock).toHaveBeenCalledTimes(1);
  expect((await handleWebSearch(tool, { writeSSE: async () => {} }, first)).errorCode).toBe(
    "MODEL_WEB_SEARCH_ALREADY_USED",
  );
  expect(fetchMock).toHaveBeenCalledTimes(1);
});
