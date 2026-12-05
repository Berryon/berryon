// Only local Better Auth eval identities are issued this prefix. Each chat or
// scripted question answer creates a model instance and one transport budget.
// The cap sits above the product's own step limit (MAX_MASTRA_STEPS plus protocol
// corrections), so it only stops runaway loops and never constrains a normal turn.
const DESIGN_EVAL_MAX_MODEL_REQUESTS = 30;
export function designEvalModelFetch(userId: string): typeof fetch | undefined {
  if (process.env.NODE_ENV !== "development" || !/^design-eval-(live|fault)-/.test(userId)) return;
  let requests = 0;
  return (input, init) => {
    if (++requests > DESIGN_EVAL_MAX_MODEL_REQUESTS)
      throw new Error("Design eval reached its runaway model-request limit for this turn");
    const deadline = AbortSignal.timeout(90_000);
    const signal = init?.signal ? AbortSignal.any([init.signal, deadline]) : deadline;
    return fetch(input, { ...init, signal });
  };
}
