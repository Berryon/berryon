import {
  attachFlowResults,
  type FlowRunView,
  flowStepMatches,
  type NodeFlowDocument,
  nodeFlowDocumentSchema,
} from "@repo/shared";

function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value && typeof value === "object") {
    return `{${Object.entries(value)
      .filter(([, item]) => item !== undefined)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([key, item]) => `${JSON.stringify(key)}:${canonical(item)}`)
      .join(",")}}`;
  }
  return JSON.stringify(value);
}

/** JSONB key order is immaterial; array order and every schema field remain significant. */
export function equalNodeFlowSaveSnapshot(a: unknown, b: unknown, ignoreRevision = false) {
  const left = nodeFlowDocumentSchema.safeParse(a);
  const right = nodeFlowDocumentSchema.safeParse(b);
  if (!left.success || !right.success) return false;
  if (ignoreRevision) {
    left.data.revision = 0;
    right.data.revision = 0;
  }
  return canonical(left.data) === canonical(right.data);
}

type Timer = ReturnType<typeof setTimeout>;

export function createNodeFlowSaveRetry(options: {
  persist: () => Promise<void>;
  isDirty: () => boolean;
  canRetry: (error: unknown) => boolean;
  onFailed: (error: unknown) => void;
  onRecovered: () => void;
  onSaving: (saving: boolean) => void;
  schedule?: (callback: () => void, delay: number) => Timer;
  cancel?: (timer: Timer) => void;
  random?: () => number;
}) {
  const schedule = options.schedule ?? setTimeout;
  const cancel = options.cancel ?? clearTimeout;
  const random = options.random ?? Math.random;
  let active: Promise<boolean> | null = null;
  let timer: Timer | null = null;
  let wake: ((proceed: boolean) => void) | null = null;
  let cooldown = false;
  let disposed = false;
  let failed = false;
  let failures = 0;

  function clearTimer() {
    if (timer !== null) cancel(timer);
    timer = null;
  }

  async function cycle() {
    let attempt = 0;
    for (;;) {
      if (disposed) return false;
      try {
        await options.persist();
        if (disposed) return false;
        failures = 0;
        failed = false;
        options.onRecovered();
        if (!options.isDirty()) return true;
        attempt = 0;
      } catch (error) {
        if (disposed) return false;
        failures += 1;
        attempt += 1;
        const retryable = options.canRetry(error);
        if (!failed && (failures >= 3 || !retryable)) {
          failed = true;
          options.onFailed(error);
        }
        if (!retryable) return false;
        if (attempt === 4) {
          cooldown = true;
          timer = schedule(() => {
            timer = null;
            cooldown = false;
            void flush();
          }, 25_000);
          return false;
        }
        const proceed = await new Promise<boolean>((resolve) => {
          wake = resolve;
          timer = schedule(
            () => {
              timer = null;
              wake = null;
              resolve(true);
            },
            [2500, 5000, 10_000][attempt - 1] + random() * 100,
          );
        });
        if (!proceed) return false;
      }
    }
  }

  function flush(force = false): Promise<boolean> {
    if (disposed) return Promise.resolve(false);
    if (active) return active;
    if (cooldown && !force) return Promise.resolve(false);
    if (force) {
      clearTimer();
      cooldown = false;
    }
    options.onSaving(true);
    active = cycle().finally(() => {
      active = null;
      if (!disposed) options.onSaving(false);
    });
    return active;
  }

  return {
    flush,
    active: () => active,
    dispose() {
      disposed = true;
      clearTimer();
      wake?.(false);
      wake = null;
    },
  };
}

export function rebaseFlowResults(
  base: NodeFlowDocument,
  local: NodeFlowDocument,
  remote: NodeFlowDocument,
  runs: FlowRunView[],
) {
  if (remote.revision <= base.revision) return null;
  let expected = base;
  let merged = local;
  for (let revision = base.revision + 1; revision <= remote.revision; revision++) {
    const run = runs.find((r) => r.projectedRevision === revision);
    if (!run) return null;
    const receipts = run.steps.flatMap((s) => (s.attached && s.receipt ? [s.receipt] : []));
    if (!receipts.length) return null;
    const applicable = receipts.filter((r) => flowStepMatches(expected, merged, r.nodeId));
    merged = { ...attachFlowResults(merged, applicable, expected), revision };
    expected = { ...attachFlowResults(expected, receipts), revision };
  }
  return equalNodeFlowSaveSnapshot(expected, remote) ? merged : null;
}
