import type { GenerationTaskSummary } from "@repo/shared";
import { layerizeOfferQueryKey } from "@/lib/layerize-offer";
import { queryClient } from "@/lib/query-client";
import { getTaskOperation } from "./generation-task-store-utils";

export function refreshLayerizeOfferForTask(task: GenerationTaskSummary): void {
  if (getTaskOperation(task) !== "decompose") return;
  void queryClient.invalidateQueries({ queryKey: layerizeOfferQueryKey });
}
