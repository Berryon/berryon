import { type LanguageModelMiddleware, wrapLanguageModel } from "ai";
import type { AgentRunUsageSource } from "../../db/schema";
import { type AgentRunUsageEntry, recordAgentRunUsage } from "../agent-run-usage";
import { isSelfHostMode } from "../self-host-mode";
import type { MastraModelConfig } from "./mastra-model";
import type { AgentModelAdapter, AgentModelCompletion, AgentModelUsage } from "./types";
import { readStepUsage } from "./usage";

type DoGenerate = Parameters<NonNullable<LanguageModelMiddleware["wrapGenerate"]>>[0]["doGenerate"];
type ModelCallUsage = Awaited<ReturnType<DoGenerate>>["usage"];

/** Reads one model call's usage as the language model reports it to middleware. */
export function readModelCallUsage(usage: ModelCallUsage | undefined): AgentModelUsage | null {
  if (!usage) return null;
  return readStepUsage({
    inputTokens: usage.inputTokens.total,
    outputTokens: usage.outputTokens.total,
    reasoningTokens: usage.outputTokens.reasoning,
    cachedInputTokens: usage.inputTokens.cacheRead,
    cacheCreationInputTokens: usage.inputTokens.cacheWrite,
    raw: usage,
  });
}

/**
 * Records the supplier usage of an Agent run's auxiliary model calls: output
 * review, copy verification, image counting, project memory and deliverable
 * slot turns. Main steps are billed from `agent_steps` instead.
 *
 * Usage recorded before the run row exists (project memory runs during
 * preflight) is held until `bindRun`.
 */
export class AgentRunUsageMeter {
  #runId: string | undefined;
  #held: Array<Omit<AgentRunUsageEntry, "runId">> = [];

  constructor(runId?: string) {
    this.#runId = runId;
  }

  async bindRun(runId: string): Promise<void> {
    this.#runId = runId;
    const held = this.#held.splice(0);
    for (const entry of held) await recordAgentRunUsage({ ...entry, runId });
  }

  async record(entry: Omit<AgentRunUsageEntry, "runId">): Promise<void> {
    if (isSelfHostMode()) return;
    if (!this.#runId) {
      this.#held.push(entry);
      return;
    }
    await recordAgentRunUsage({ ...entry, runId: this.#runId });
  }

  model(config: MastraModelConfig, source: AgentRunUsageSource): MastraModelConfig {
    if (isSelfHostMode()) return config;
    const record = (usage: ModelCallUsage | undefined) =>
      this.record({ source, identity: config.identity, usage: readModelCallUsage(usage) });
    const middleware: LanguageModelMiddleware = {
      wrapGenerate: async ({ doGenerate }) => {
        const result = await doGenerate();
        await record(result.usage);
        return result;
      },
      wrapStream: async ({ doStream }) => {
        const result = await doStream();
        return {
          ...result,
          stream: result.stream.pipeThrough(
            new TransformStream({
              async transform(part, controller) {
                if (part.type === "finish") await record(part.usage);
                controller.enqueue(part);
              },
            }),
          ),
        };
      },
    };
    return { ...config, model: wrapLanguageModel({ model: config.model, middleware }) };
  }

  adapter(adapter: AgentModelAdapter, source: AgentRunUsageSource): AgentModelAdapter {
    if (isSelfHostMode()) return adapter;
    return {
      identity: adapter.identity,
      createSession: (request) => {
        const session = adapter.createSession(request);
        return {
          streamTurn: (input) => {
            const turn = session.streamTurn(input);
            let final: Promise<AgentModelCompletion> | undefined;
            return {
              [Symbol.asyncIterator]: () => turn[Symbol.asyncIterator](),
              final: () => {
                final ??= turn.final().then(async (completion) => {
                  await this.record({
                    source,
                    identity: adapter.identity,
                    usage: completion.usage,
                  });
                  return completion;
                });
                return final;
              },
            };
          },
        };
      },
    };
  }
}
