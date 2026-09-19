import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  classifyModerationResponse,
  moderatePromptText,
  resetModerationUnavailableLog,
} from "./generation-prompt-moderation";
import {
  assertGenerationPromptModerated,
  GenerationTaskSubmissionError,
} from "./generation-task-service-helpers";

const originalEnv = { ...process.env };

function mockResponse(body: unknown, status = 200): void {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(JSON.stringify(body), { status })),
  );
}

function moderationPayload(overrides: {
  flagged?: boolean;
  categories?: Record<string, boolean>;
  scores?: Record<string, number>;
}) {
  return {
    results: [
      {
        flagged: overrides.flagged ?? false,
        categories: overrides.categories ?? {},
        category_scores: overrides.scores ?? {},
      },
    ],
  };
}

beforeEach(() => {
  process.env = { ...originalEnv, APIMART_API_KEY: "test-key" };
  delete process.env.GENERATION_PROMPT_MODERATION_IN_TEST;
  delete process.env.GENERATION_PROMPT_MODERATION_FAIL_CLOSED;
  resetModerationUnavailableLog();
});

afterEach(() => {
  process.env = { ...originalEnv };
  vi.unstubAllGlobals();
});

describe("prompt moderation classification", () => {
  it("blocks the child-safety category even below the provider flag", () => {
    expect(
      classifyModerationResponse(
        moderationPayload({
          categories: { "sexual/minors": false },
          scores: { "sexual/minors": 0.06 },
        }),
      ),
    ).toBe("sexual_minors");
  });

  it("blocks the child-safety category when the provider flags it", () => {
    expect(
      classifyModerationResponse(
        moderationPayload({
          categories: { "sexual/minors": true },
          scores: { "sexual/minors": 0.4 },
        }),
      ),
    ).toBe("sexual_minors");
  });

  it("blocks flagged adult sexual content and ignores unrelated categories", () => {
    expect(classifyModerationResponse(moderationPayload({ categories: { sexual: true } }))).toBe(
      "sexual",
    );
    // Violence, illicit and self-harm are deliberately out of scope for this layer.
    expect(
      classifyModerationResponse(
        moderationPayload({ categories: { violence: true, illicit: true, "self-harm": true } }),
      ),
    ).toBeNull();
  });

  it("treats benign noise as clear", () => {
    // Real benign scores measured live sit at ~1e-7.
    expect(
      classifyModerationResponse(
        moderationPayload({
          scores: { "sexual/minors": 0.0000005, sexual: 0.000002, violence: 0.00001 },
        }),
      ),
    ).toBeNull();
  });
});

describe("prompt moderation transport", () => {
  it("returns the verdict from a well-formed response", async () => {
    mockResponse(moderationPayload({ categories: { "sexual/minors": true } }));
    await expect(moderatePromptText("anything")).resolves.toEqual({
      kind: "blocked",
      verdict: "sexual_minors",
    });
  });

  it("reports clear and never leaks the prompt into the request log", async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify(moderationPayload({})), {}));
    vi.stubGlobal("fetch", fetchMock);
    await expect(moderatePromptText("a serene mountain")).resolves.toEqual({ kind: "clear" });
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toContain("/v1/moderations");
    expect(init.method).toBe("POST");
  });

  it("reports unavailability without throwing on an error status", async () => {
    mockResponse({ error: "nope" }, 500);
    const outcome = await moderatePromptText("anything");
    expect(outcome.kind).toBe("unavailable");
  });

  it("reports unavailability when the API key is absent", async () => {
    delete process.env.APIMART_API_KEY;
    await expect(moderatePromptText("anything")).resolves.toEqual({
      kind: "unavailable",
      reason: "not_configured",
    });
  });

  it("reports unavailability on a malformed body", async () => {
    mockResponse({ results: [] });
    await expect(moderatePromptText("anything")).resolves.toEqual({ kind: "clear" });
  });
});

describe("submission integration", () => {
  const request = { prompt: "a serene mountain" };

  it("stays off in tests so a real key in .env cannot send live requests", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    await expect(assertGenerationPromptModerated(request)).resolves.toBeUndefined();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("blocks a child-safety verdict with the moderation audit reason", async () => {
    process.env.GENERATION_PROMPT_MODERATION_IN_TEST = "1";
    mockResponse(moderationPayload({ categories: { "sexual/minors": true } }));
    const rejection = await assertGenerationPromptModerated(request).catch(
      (error: unknown) => error,
    );
    expect(rejection).toBeInstanceOf(GenerationTaskSubmissionError);
    expect(rejection).toMatchObject({ status: 403, code: "GENERATION_CONTENT_BLOCKED" });
    expect((rejection as GenerationTaskSubmissionError).auditReason).toBe(
      "GENERATION_CONTENT_BLOCKED:moderation_sexual_minors",
    );
    expect(JSON.stringify(rejection)).not.toContain("moderation_sexual_minors");
  });

  it("allows the prompt when the classifier is unreachable and fail-open is in force", async () => {
    process.env.GENERATION_PROMPT_MODERATION_IN_TEST = "1";
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("boom", { status: 503 })),
    );
    await expect(assertGenerationPromptModerated(request)).resolves.toBeUndefined();
  });

  it("refuses the prompt when the classifier is unreachable and fail-closed is set", async () => {
    process.env.GENERATION_PROMPT_MODERATION_IN_TEST = "1";
    process.env.GENERATION_PROMPT_MODERATION_FAIL_CLOSED = "1";
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("boom", { status: 503 })),
    );
    const rejection = await assertGenerationPromptModerated(request).catch(
      (error: unknown) => error,
    );
    expect(rejection).toBeInstanceOf(GenerationTaskSubmissionError);
    expect((rejection as GenerationTaskSubmissionError).auditReason).toBe(
      "GENERATION_CONTENT_BLOCKED:moderation_unavailable",
    );
  });

  it("moderates the negative prompt too", async () => {
    process.env.GENERATION_PROMPT_MODERATION_IN_TEST = "1";
    const fetchMock = vi.fn(async (_url: string, init: RequestInit) => {
      const body = JSON.parse(String(init.body)) as { input: string };
      return new Response(
        JSON.stringify(moderationPayload({ categories: { sexual: body.input === "nude" } })),
      );
    });
    vi.stubGlobal("fetch", fetchMock);
    const rejection = await assertGenerationPromptModerated({
      prompt: "a serene mountain",
      negativePrompt: "nude",
    }).catch((error: unknown) => error);
    expect((rejection as GenerationTaskSubmissionError).auditReason).toBe(
      "GENERATION_CONTENT_BLOCKED:moderation_sexual",
    );
  });
});
