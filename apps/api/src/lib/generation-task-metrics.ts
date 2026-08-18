type GenerationMetricValue = boolean | null | number | string | undefined;

export type GenerationTaskMetricEvent =
  | "generation_task_submitted"
  | "generation_task_started"
  | "generation_task_succeeded"
  | "generation_task_failed"
  | "generation_task_retry_scheduled"
  | "generation_task_deferred";

export function buildGenerationTaskMetric(
  event: GenerationTaskMetricEvent,
  fields: Record<string, GenerationMetricValue>,
) {
  return {
    event,
    ...Object.fromEntries(Object.entries(fields).filter(([, value]) => value !== undefined)),
  };
}
