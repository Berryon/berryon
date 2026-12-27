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
 * Meter auxiliary calls here. Main steps use agent_steps. Preflight usage is buffered until
 * bindRun attaches it to the persisted run.
 */
export class AgentRunUsageMeter {
  #runId: string | undefined;
  #deferred: boolean;
  #held: Array<Omit<AgentRunUsageEntry, "runId">> = [];
  #pending = new Set<Promise<void>>();

  constructor(runId?: string, options?: { deferred?: boolean }) {
    this.#runId = runId;
    this.#deferred = options?.deferred ?? false;
  }

  #enqueue(entry: AgentRunUsageEntry): void {
    const task = recordAgentRunUsage(entry).finally(() => {
      this.#pending.delete(task);
    });
    task.catch(() => undefined);
    this.#pending.add(task);
  }

  async bindRun(runId: string): Promise<void> {
    this.#runId = runId;
    const held = this.#held.splice(0);
    if (this.#deferred) {
      for (const entry of held) this.#enqueue({ ...entry, runId });
      await this.flush();
    } else {
      for (const entry of held) await recordAgentRunUsage({ ...entry, runId });
    }
  }

  async record(entry: Omit<AgentRunUsageEntry, "runId">): Promise<void> {
    if (isSelfHostMode()) return;
    if (!this.#runId) {
      this.#held.push(entry);
      return;
    }
    if (this.#deferred) {
      this.#enqueue({ ...entry, runId: this.#runId });
      return;
    }
    await recordAgentRunUsage({ ...entry, runId: this.#runId });
  }

  async flush(): Promise<void> {
    while (this.#pending.size > 0) {
      await Promise.all([...this.#pending]);
    }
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
