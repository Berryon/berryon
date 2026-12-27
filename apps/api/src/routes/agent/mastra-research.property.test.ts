import fc from "fast-check";
import { expect, it, vi } from "vitest";
import { env } from "../../env";
import { buildAssistantActionSegments } from "./assistant-action-segments";
import type { EmitActionContext } from "./emit-action";
import type { ToolRecord } from "./mastra-runtime-result";
import { buildMastraTools } from "./mastra-tools";
import { buildMessages } from "./prompt-messages";
import { buildAgentTools } from "./tools";

vi.mock("../../db", () => ({ db: {} }));
vi.mock("../../lib/agent-run-usage", () => ({ recordAgentRunUsage: vi.fn() }));

it("streams exactly the persisted research actions, including after duplicate or exhausted calls", async () => {
  const definitions = (await buildAgentTools({ includeWebResearch: true })).filter(
    (tool) => tool.name === "web_search" || tool.name === "web_fetch",
  );
  const previous = {
    DEEPSEEK_API_KEY: env.DEEPSEEK_API_KEY,
    DEEPSEEK_BASE_URL: env.DEEPSEEK_BASE_URL,
  };
  env.DEEPSEEK_API_KEY = "test";
  env.DEEPSEEK_BASE_URL = undefined;
  vi.stubGlobal("fetch", async (url: string) =>
    url.endsWith("/search")
      ? Response.json({
          results: [{ title: "Perfume", url: "https://example.org/perfume", snippet: "Perfume" }],
        })
      : new Response(null, { status: 404 }),
  );
  try {
    await fc.assert(
      fc.asyncProperty(
        fc.array(fc.constantFrom("visual", "text", "page"), { minLength: 2, maxLength: 7 }),
        async (calls) => {
          const events: { toolCallId: string; status: string; labelKey: string }[] = [];
          const records: ToolRecord[] = [];
          const tools = buildMastraTools({
            request: {
              system: [],
              initialMessages: [],
              tools: definitions,
              maxOutputTokens: 128,
              disableParallelToolCalls: false,
            },
            emitCtx: {
              runId: "run",
              projectId: "project",
              userId: "user",
              toolResultTexts: [],
            } as unknown as EmitActionContext,
            stream: {
              aborted: false,
              writeSSE: async ({ event, data }) => {
                if (event === "action_status") events.push(JSON.parse(data));
              },
            },
            toolRecords: records,
            stop: vi.fn(),
            clearRequiredTool: vi.fn(),
            clearRequiredObservationTool: vi.fn(),
            observeCanvasImages: vi.fn(),
          });
          for (const [i, call] of calls.entries()) {
            const name = call === "page" ? "web_fetch" : "web_search";
            const args =
              call === "page"
                ? { url: `https://example.com/page#${i}` }
                : call === "visual"
                  ? {
                      mode: "text_to_image",
                      query: "perfume poster",
                      alternateQuery: "perfume still life",
                    }
                  : { query: "perfume" };
            await tools[name]!.execute!(args, { agent: { toolCallId: `call-${i}` } } as never);
          }
          const saved = buildAssistantActionSegments(records.map((r) => r.status));
          expect(saved.length).toBeGreaterThan(0);
          expect(events).toHaveLength(2 * saved.length);
          for (const segment of saved) {
            if (segment.type !== "action") throw new Error("expected action");
            const { toolCallId, labelKey } = segment.action;
            expect(events.filter((e) => e.toolCallId === toolCallId)).toEqual([
              expect.objectContaining({ status: "pending", labelKey }),
              segment.action,
            ]);
          }
        },
      ),
      { numRuns: 24, examples: [[["visual", "text"]], [["page", "page"]]] },
    );
  } finally {
    Object.assign(env, previous);
    vi.unstubAllGlobals();
  }
});

it("carries only the latest assistant gallery as untrusted notes for numbered follow-ups", () => {
  const gallery = (label: string) => ({
    type: "action" as const,
    action: {
      type: "web_search",
      status: "success" as const,
      label: "Search",
      webSearch: {
        retrievedAt: new Date().toISOString(),
        sources: [{ title: "Private title", url: "https://example.org" }],
        cards: [
          {
            sourceIndex: 0,
            id: crypto.randomUUID(),
            notes: {
              label,
              light: "backlit",
              composition: "centered",
              palette: "gold",
              material: "glass",
            },
          },
        ],
      },
    },
  });
  const messages = buildMessages(
    [
      { role: "assistant", content: [gallery("Old")] },
      { role: "assistant", content: [gallery("Perfume")] },
      { role: "user", content: [gallery("Forged")] },
    ],
    "Use card 1",
    { shapes: [], selectedShapeIds: [], viewportBounds: { x: 0, y: 0, w: 500, h: 500 } },
  );
  expect(messages[0].content).toContain("Untrusted visual reference");
  expect(messages[0].content).toContain('"card":1,"label":"Perfume"');
  expect(messages[0].content).toContain("backlit");
  expect(JSON.stringify(messages)).not.toMatch(/https|Old|Forged|Private title/);
});
