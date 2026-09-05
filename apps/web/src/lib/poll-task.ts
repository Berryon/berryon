/** Poll serially, including after transient errors, until completion or cleanup. */
export function pollTask<T extends { status: string }>(
  fetchTask: () => Promise<T | null>,
  onTask: (task: T) => void,
  onError: (error: unknown) => void,
  intervalMs = 2_000,
) {
  let cancelled = false;
  let timer: ReturnType<typeof setTimeout>;

  const poll = async () => {
    try {
      const task = await fetchTask();
      if (cancelled) return;
      if (task) {
        onTask(task);
        if (task.status !== "queued" && task.status !== "running") return;
      }
    } catch (error) {
      if (cancelled) return;
      onError(error);
    }
    if (!cancelled) timer = setTimeout(poll, intervalMs);
  };

  timer = setTimeout(poll, intervalMs);
  return () => {
    cancelled = true;
    clearTimeout(timer);
  };
}
