import type { AgentModelCompletion, AgentModelTurn } from "./types";

export function createAgentModelTurn(
  execute: (emitText: (text: string) => void) => Promise<AgentModelCompletion>,
): AgentModelTurn {
  const queued: Array<{ type: "text_delta"; text: string }> = [];
  let wakeConsumer: (() => void) | undefined;
  let complete = false;
  let failed = false;
  let failure: unknown;
  let iteratorCreated = false;

  const completion = execute((text) => {
    queued.push({ type: "text_delta", text });
    wakeConsumer?.();
    wakeConsumer = undefined;
  }).then(
    (result) => {
      complete = true;
      wakeConsumer?.();
      wakeConsumer = undefined;
      return result;
    },
    (error: unknown) => {
      failed = true;
      failure = error;
      wakeConsumer?.();
      wakeConsumer = undefined;
      throw error;
    },
  );
  void completion.catch(() => undefined);

  return {
    final: () => completion,
    [Symbol.asyncIterator]() {
      if (iteratorCreated) throw new Error("An agent model turn can only be consumed once");
      iteratorCreated = true;
      return {
        async next() {
          while (queued.length === 0 && !complete && !failed) {
            await new Promise<void>((resolve) => {
              wakeConsumer = resolve;
            });
          }
          const delta = queued.shift();
          if (delta) return { done: false as const, value: delta };
          if (failed) throw failure;
          return { done: true as const, value: undefined };
        },
      };
    },
  };
}
