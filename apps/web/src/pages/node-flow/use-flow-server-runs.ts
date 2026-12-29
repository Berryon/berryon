import {
  type FlowApproval,
  type FlowRunList,
  type FlowRunView,
  flowPlanDigest,
  flowRunActive,
  flowRunCaps,
  nodeFlowDocumentSchema,
  planNodeFlowGroupExecution,
} from "@repo/shared";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { fetchProjectById } from "@/hooks/use-projects";
import { ApiError, quietApi, unwrap } from "@/lib/api";
import { getDesktopAiNeed, showApiKeyToast } from "@/lib/api-keys";
import { accountRequest, getCurrentUserId } from "@/lib/auth-client";
import { refreshDesktopBalance } from "@/lib/desktop-account";
import { promptFirstPurchase } from "@/lib/first-purchase";
import { submitGenerationCommand } from "@/lib/generation-command-headers";
import type { NodeFlowGroupExecutionView } from "@/lib/node-flow-group-execution-runner";
import { refreshWebPricingTariffs } from "@/lib/pricing-tariffs-client";
import type { useNodeFlow } from "./use-node-flow";
import type { NodeFlowGroupExecutionController } from "./use-node-flow-group-execution";

export async function getRuns(
  projectId: string,
  ownerId: string | undefined,
  signal?: AbortSignal,
): Promise<FlowRunList> {
  try {
    const list = await unwrap(
      quietApi.api["flow-runs"][":projectId"].$get(
        { param: { projectId } },
        { ...accountRequest(ownerId), init: { signal, cache: "no-store" } },
      ),
    );
    if (!Array.isArray(list.runs)) throw new Error("Unexpected run list");
    return list;
  } catch (error) {
    if (error instanceof ApiError && error.status === 404 && !error.code)
      return { enabled: false, runs: [], revision: 0 };
    throw error;
  }
}
export function flowRunPollInterval(list: FlowRunList | undefined): number | false {
  if (list?.runs.some(flowRunActive)) return 2000;
  return list?.enabled === false ? false : 10000;
}

export function useFlowRunFeed(projectId: string, ownerId: string | undefined) {
  const client = useQueryClient();
  const query = useQuery({
    queryKey: ["flow-runs", ownerId, projectId],
    queryFn: ({ signal }) => getRuns(projectId, ownerId, signal),
    enabled: !!ownerId,
    refetchInterval: (q) => flowRunPollInterval(q.state.data),
    refetchOnWindowFocus: "always",
    refetchOnMount: "always",
  });
  const data = ownerId ? query.data : undefined;
  const active = data?.runs.filter(flowRunActive) ?? [];
  const owned = new Set(active.flatMap((r) => r.steps.map((s) => s.nodeId)));
  const last = useRef(new Set<string>());
  useEffect(() => {
    if (!data) return;
    const next = new Set(data.runs.filter(flowRunActive).map((r) => r.id));
    if ([...last.current].some((id) => !next.has(id))) {
      void client.invalidateQueries({ queryKey: ["user", "me"] });
      refreshDesktopBalance();
    }
    if (data.runs.some((run) => last.current.has(run.id) && run.reason === "QUOTE_CHANGED"))
      void refreshWebPricingTariffs({ force: true });
    last.current = next;
  }, [data, client]);
  return {
    list: data,
    updatedAt: query.dataUpdatedAt,
    owned,
    active,
    refresh: query.refetch,
    approve: async (command: FlowApproval, unchanged: () => boolean, purchaseChecked = false) => {
      if (
        !ownerId ||
        (!purchaseChecked && command.total > 0 && (await promptFirstPurchase(ownerId)))
      )
        return false;
      await submitGenerationCommand((headers) => {
        if (getCurrentUserId() !== ownerId || !unchanged())
          throw new ApiError("Flow changed", "FLOW_CHANGED", undefined, 409);
        return unwrap(
          quietApi.api["flow-runs"].$post(
            { json: command },
            { headers: { ...accountRequest(ownerId).headers, ...headers } },
          ),
        );
      }, command.approvalId);
      return true;
    },
    stop: async (id: string) => {
      await unwrap(
        quietApi.api["flow-runs"][":projectId"][":id"].stop.$post(
          { param: { projectId, id } },
          accountRequest(ownerId),
        ),
      );
    },
    projectId,
    ownerId,
    read: async () => {
      const project = await fetchProjectById(projectId, ownerId, { noStore: true });
      const runs = await getRuns(projectId, ownerId);
      if (!ownerId || getCurrentUserId() !== ownerId) throw new Error("Account changed");
      const document = nodeFlowDocumentSchema.parse(project.canvasData);
      return { document, name: project.name, runs: runs.runs };
    },
  };
}

export function flowRunView(
  run: FlowRunView,
  plan?: NodeFlowGroupExecutionController["plan"],
): NodeFlowGroupExecutionView {
  const failed = run.steps
    .filter(
      (s) =>
        s.phase === "failed" &&
        (!plan ||
          plan.steps.some((step) => step.nodeId === s.nodeId && step.runStatus !== "succeeded")),
    )
    .map((s) => s.nodeId);
  return {
    phase: flowRunActive(run)
      ? "running"
      : run.status === "review"
        ? "changed"
        : run.status === "stopped"
          ? "stopped"
          : failed.length
            ? "failed"
            : !plan || plan.reasons.includes("nothingToRun")
              ? "completed"
              : "idle",
    activeNodeIds: run.steps
      .filter((s) => s.phase === "prepared" || s.phase === "admitted")
      .map((s) => s.nodeId),
    failedNodeIds: failed,
    failedNodeId: failed[0] ?? null,
    blockedNodeIds: run.steps.filter((s) => s.phase === "blocked").map((s) => s.nodeId),
    completedCount: run.steps.filter((s) => ["succeeded", "partial", "skipped"].includes(s.phase))
      .length,
    totalCount: run.steps.length,
    confirmedTotalMicroUsd: run.total,
  };
}

export function useServerGroupExecution(
  feed: ReturnType<typeof useFlowRunFeed>,
  flow: ReturnType<typeof useNodeFlow>,
  browser: NodeFlowGroupExecutionController,
  groupId: string | null,
  billingEnabled: boolean,
) {
  const { t } = useTranslation("nodeFlow");
  const [starting, setStarting] = useState(false);
  const pending = useRef(false);
  const uncertain = useRef<FlowApproval | null>(null);
  const { list, ownerId, projectId, refresh } = feed;
  const serverRun = list?.runs.find((r) => !r.agent && r.groupId === groupId);
  const active = serverRun && flowRunActive(serverRun);
  const server = !!(active || list?.enabled) && browser.view.phase !== "running";
  const { plan } = browser;
  const start = async () => {
    if (
      !ownerId ||
      !groupId ||
      !list?.enabled ||
      !plan?.canRun ||
      pending.current ||
      active ||
      plan.totalMicroUsd === null
    )
      return;
    pending.current = true;
    setStarting(true);
    try {
      if (billingEnabled && (await promptFirstPurchase(ownerId))) return;
      if (!(await flow.save())) return;
      const saved = flow.readDocument();
      const current = planNodeFlowGroupExecution(saved, groupId, { billingEnabled });
      const digest = await flowPlanDigest(plan);
      if (
        !current?.canRun ||
        digest !== (await flowPlanDigest(current)) ||
        JSON.stringify(flowRunCaps(plan)) !== JSON.stringify(flowRunCaps(current))
      ) {
        toast.info(t("groupExecution.changed"));
        return;
      }
      const seen = Math.max(0, ...list.runs.map((r) => r.sequence));
      const input = {
        projectId,
        groupId,
        seen,
        digest,
        revision: saved.revision,
        caps: flowRunCaps(plan),
        total: plan.totalMicroUsd,
      };
      const old = uncertain.current;
      const approvalId =
        old &&
        old.projectId === projectId &&
        old.groupId === groupId &&
        old.digest === digest &&
        old.revision === saved.revision &&
        old.seen === seen &&
        old.total === input.total
          ? old.approvalId
          : crypto.randomUUID();
      const command = { ...input, approvalId };
      uncertain.current = command;
      if (!(await feed.approve(command, () => flow.readDocument() === saved, true))) return;
      uncertain.current = null;
      toast.success(t("groupExecution.accepted"));
    } catch (error) {
      if (error instanceof ApiError && error.status && error.status < 500 && error.status !== 408) {
        uncertain.current = null;
        const need = getDesktopAiNeed(error.code);
        if (need) showApiKeyToast(need);
        else
          toast.error(
            t(
              error.code === "INSUFFICIENT_BALANCE"
                ? "groupExecution.insufficientBalance"
                : "groupExecution.changed",
            ),
          );
      } else toast.error(t("groupExecution.unconfirmed"));
    } finally {
      await refresh();
      pending.current = false;
      setStarting(false);
    }
  };
  const stop = async (id: string) => {
    try {
      await feed.stop(id);
    } catch {
      toast.error(t("groupExecution.stopFailed"));
    }
    await refresh();
  };
  const runningProgress = { ...browser.runningProgress };
  for (const r of feed.active) {
    if (r.agent) continue;
    const v = flowRunView(r);
    runningProgress[r.groupId] = { done: v.completedCount, total: v.totalCount };
  }
  const waiting = server && !!list && list.revision > flow.document.revision;
  return {
    ...browser,
    runningProgress,
    view: server && serverRun ? flowRunView(serverRun, plan) : browser.view,
    server,
    serverRun: server ? serverRun : undefined,
    disabled: !list || starting || waiting,
    start: server ? start : browser.start,
    retry: server ? start : browser.retry,
    cancel: active ? () => stop(serverRun.id) : browser.cancel,
    stop,
  };
}
