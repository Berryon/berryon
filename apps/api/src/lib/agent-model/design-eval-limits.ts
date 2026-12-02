// Only local Better Auth eval identities are issued this prefix. Each chat or
// scripted question answer creates a model instance and one transport budget.
export function designEvalModelFetch(userId: string): typeof fetch | undefined {
  if (process.env.NODE_ENV !== "development" || !/^design-eval-(live|fault)-/.test(userId)) return;
  let requests = 0;
  return (input, init) => {
    if (++requests > 6) throw new Error("Design eval reached six model requests for this turn");
    const deadline = AbortSignal.timeout(90_000);
    const signal = init?.signal ? AbortSignal.any([init.signal, deadline]) : deadline;
    return fetch(input, { ...init, signal });
  };
}
