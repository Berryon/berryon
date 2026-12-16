import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { projectKeys } from "@/hooks/use-projects";
import { useConfirmedUserId } from "@/lib/auth-client";
import {
  cloneFlowShowcase,
  deleteFlowShowcase,
  flowShowcaseKeys,
  listFlowShowcases,
  publishFlowShowcase,
  updateFlowShowcase,
} from "@/lib/flow-showcase-api";

export function useFlowShowcases(enabled = true) {
  const userId = useConfirmedUserId();
  return useQuery({
    queryKey: flowShowcaseKeys.list(userId),
    enabled: enabled && Boolean(userId),
    retry: false,
    queryFn: ({ signal }) => listFlowShowcases(userId, signal),
  });
}

function useInvalidateShowcases() {
  const client = useQueryClient();
  return () => client.invalidateQueries({ queryKey: flowShowcaseKeys.all });
}

export function useCloneFlowShowcase() {
  const client = useQueryClient();
  const userId = useConfirmedUserId();
  const keys = projectKeys(userId);
  return useMutation({
    mutationKey: [...keys.all, "clone"],
    mutationFn: (id: string) => cloneFlowShowcase(id, userId),
    // The clone is a new project: refresh the switcher and `/projects`, as creating one does.
    onSuccess: () => client.invalidateQueries({ queryKey: keys.lists() }),
  });
}

export function usePublishFlowShowcase() {
  const invalidate = useInvalidateShowcases();
  return useMutation({ mutationFn: publishFlowShowcase, onSuccess: invalidate });
}

export function useUpdateFlowShowcase() {
  const invalidate = useInvalidateShowcases();
  return useMutation({ mutationFn: updateFlowShowcase, onSuccess: invalidate });
}

export function useDeleteFlowShowcase() {
  const invalidate = useInvalidateShowcases();
  return useMutation({ mutationFn: deleteFlowShowcase, onSuccess: invalidate });
}
