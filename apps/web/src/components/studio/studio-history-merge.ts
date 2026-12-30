import type { InfiniteData } from "@tanstack/react-query";
import { ACTIVE_TASK_STATUSES } from "@/site/lib/marketing-tools-api";
import type { StudioHistoryPage, StudioMediaFact, StudioTask } from "./studio-api";

export type StudioHistoryData = InfiniteData<StudioHistoryPage, unknown>;

export function isActiveStudioTask(task: StudioTask): boolean {
  return task.status === "awaiting_submission" || ACTIVE_TASK_STATUSES.has(task.status);
}

export function mergeStudioHistoryPoll(
  pages: readonly StudioHistoryPage[],
  updates: readonly StudioHistoryPage[],
): StudioHistoryPage[] {
  if (pages.length === 0) return [];
  if (updates.length === 0) return [...pages];

  const updatesById = new Map<string, StudioTask>();
  const updateOrder: string[] = [];
  for (const update of updates) {
    for (const task of update.tasks) {
      if (!updatesById.has(task.id)) updateOrder.push(task.id);
      updatesById.set(task.id, task);
    }
  }

  const existingIds = new Set<string>();
  for (const page of pages) {
    for (const task of page.tasks) existingIds.add(task.id);
  }
  const newTasks = updateOrder
    .filter((id) => !existingIds.has(id))
    .map((id) => updatesById.get(id)!);

  const factUpdates: Record<string, StudioMediaFact> = {};
  for (const update of updates) {
    Object.assign(factUpdates, update.mediaFacts);
  }
  const updatedFactIds = Object.keys(factUpdates);
  const existingFactIds = new Set<string>();
  for (const page of pages) {
    for (const id of Object.keys(page.mediaFacts)) existingFactIds.add(id);
  }

  const seen = new Set<string>();
  return pages.map((page, pageIndex) => {
    const tasks: StudioTask[] = [];
    if (pageIndex === 0) {
      for (const task of newTasks) {
        seen.add(task.id);
        tasks.push(task);
      }
    }
    for (const task of page.tasks) {
      if (seen.has(task.id)) continue;
      seen.add(task.id);
      tasks.push(updatesById.get(task.id) ?? task);
    }

    let mediaFacts = page.mediaFacts;
    for (const id of updatedFactIds) {
      if (!(id in page.mediaFacts) && !(pageIndex === 0 && !existingFactIds.has(id))) continue;
      if (mediaFacts === page.mediaFacts) mediaFacts = { ...page.mediaFacts };
      mediaFacts[id] = factUpdates[id];
    }

    return { ...page, tasks, mediaFacts };
  });
}
