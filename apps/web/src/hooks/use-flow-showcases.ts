import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { projectKeys } from "@/hooks/use-projects";
import { useSession } from "@/lib/auth-client";
import {
  cloneFlowShowcase,
  deleteFlowShowcase,
  flowShowcaseKeys,
  listFlowShowcases,
  publishFlowShowcase,
  updateFlowShowcase,
} from "@/lib/flow-showcase-api";

export function useFlowShowcases(enabled = true) {
  const { data: session } = useSession();
  const userId = session?.user.id;
  return useQuery({
    queryKey: flowShowcaseKeys.list(userId),
    enabled: enabled && Boolean(userId),
    retry: false,
    queryFn: ({ signal }) => listFlowShowcases(signal),
  });
}

function useInvalidateShowcases() {
  const client = useQueryClient();
  return () => client.invalidateQueries({ queryKey: flowShowcaseKeys.all });
}

export function useCloneFlowShowcase() {
  const client = useQueryClient();
  const { data: session } = useSession();
  const keys = projectKeys(session?.user.id);
  return useMutation({
    mutationKey: [...keys.all, "clone"],
    mutationFn: cloneFlowShowcase,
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
