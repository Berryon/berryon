import {
  type FlowRunView,
  type GenerationTaskSummary,
  isFlowAudio,
  type NodeFlowDocument,
} from "@repo/shared";
import { useQuery } from "@tanstack/react-query";
import { useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";
import { quietApi, unwrap } from "@/lib/api";
import { useBillingEnabled } from "@/lib/billing-display";
import { type FlowRunBaseline, previewFlowRuns } from "@/lib/node-flow-run-preview";
import type { NodeFlowResultActions } from "./node-flow-result-actions";

type LoadImage = NodeFlowResultActions["loadImage"];
type Dimensions = Parameters<LoadImage>[2];

const ACTIVE_TASKS: ReadonlySet<GenerationTaskSummary["status"]> = new Set([
  "awaiting_submission",
  "queued",
  "running",
]);

export function findStepStart(
  tasks: readonly Pick<GenerationTaskSummary, "id" | "status" | "type" | "createdAt">[],
  runs: readonly FlowRunView[],
  document: NodeFlowDocument,
): { nodeId: string; startedAt: string } | null {
  const admitted = runs.flatMap((run) => run.steps.filter((step) => step.phase === "admitted"));
  if (admitted.length !== 1) return null;
  const claimed = new Set(document.runs.map((run) => run.taskId));
  const [task, other] = tasks.filter(
    (item) => ACTIVE_TASKS.has(item.status) && !claimed.has(item.id),
  );
  return task && !other ? { nodeId: admitted[0]!.nodeId, startedAt: task.createdAt } : null;
}

export function useFlowRunPreview(
  document: NodeFlowDocument,
  feed: {
    projectId: string;
    ownerId: string | undefined;
    list: { runs: FlowRunView[] } | undefined;
    active: readonly FlowRunView[];
  },
) {
  const billingEnabled = useBillingEnabled();
  const baselines = useRef<Map<string, FlowRunBaseline> | null>(null);
  const runs = feed.list?.runs;
  if (runs) {
    const watched = baselines.current !== null;
    baselines.current ??= new Map();
    for (const run of runs)
      if (!baselines.current.has(run.id)) baselines.current.set(run.id, { document, watched });
  }
  const [measured, setMeasured] = useState<Readonly<Record<string, Dimensions>>>({});
  const sized = useMemo(
    () =>
      runs?.map((run) => ({
        ...run,
        steps: run.steps.map((step) => {
          const { receipt } = step;
          if (!receipt || isFlowAudio(receipt)) return step;
          if (!receipt.results.some((result) => measured[result.mediaId])) return step;
          const results = receipt.results.map((result) => ({
            ...measured[result.mediaId],
            ...result,
          }));
          return { ...step, receipt: { ...receipt, results } as typeof receipt };
        }),
      })),
    [measured, runs],
  );
  const preview = useMemo(
    () => previewFlowRuns(document, sized ?? [], baselines.current ?? new Map(), billingEnabled),
    [document, sized, billingEnabled],
  );

  const step = feed.active
    .flatMap((run) => run.steps.filter((item) => item.phase === "admitted"))
    .map((item) => item.nodeId)
    .join("|");
  const { data: tasks } = useQuery<GenerationTaskSummary[]>({
    queryKey: ["node-flow", "admitted-task", feed.ownerId, feed.projectId, step],
    enabled: !!step && !!feed.ownerId,
    staleTime: Number.POSITIVE_INFINITY,
    refetchInterval: ({ state }) =>
      findStepStart(state.data ?? [], feed.active, document) ? false : 15_000,
    queryFn: async ({ signal }) => {
      const page = await unwrap(
        quietApi.api["generation-tasks"].browse.$post(
          { json: { projectId: feed.projectId, size: 20, cursor: null, orderBy: "createdAt" } },
          { init: { signal } },
        ),
      );
      return page.tasks;
    },
  });
  const start = findStepStart(tasks ?? [], feed.active, document);
  return {
    ...preview,
    stepStartedAt: (nodeId: string) => (start?.nodeId === nodeId ? start.startedAt : null),
    measured,
    measure: useCallback((mediaId: string, dimensions: Dimensions) => {
      setMeasured((current) =>
        current[mediaId] ? current : { ...current, [mediaId]: { ...dimensions } },
      );
    }, []),
  };
}

export function useFlowPreviewImages(
  preview: Pick<ReturnType<typeof useFlowRunPreview>, "measured" | "measure">,
  document: NodeFlowDocument,
  loadImage: LoadImage,
): LoadImage {
  const { measured, measure } = preview;
  const written = useRef(new Set<string>());
  useLayoutEffect(() => {
    for (const { id, media } of document.nodes) {
      if (!media || !measured[media.id] || written.current.has(media.id)) continue;
      written.current.add(media.id);
      loadImage(id, media, measured[media.id]!);
    }
  }, [document, loadImage, measured]);
  return (nodeId, media, dimensions) => {
    if (document.nodes.find((node) => node.id === nodeId)?.media?.id === media.id)
      return loadImage(nodeId, media, dimensions);
    measure(media.id, dimensions);
    return false;
  };
}
