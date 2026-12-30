import {
  FLOW_SHOTS_MICRO_USD,
  type FlowShotsRequest,
  type FlowShotsResponse,
  type NodeFlowDocument,
  type NodeFlowNode,
} from "@repo/shared";
import { useCallback, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import {
  classifyFlowAiError,
  type FlowAiErrorState,
  requestFlowShots,
} from "@/components/node-flow/flow-ai-client";
import { ApiError } from "@/lib/api";
import { showApiKeyToast } from "@/lib/api-keys";
import {
  createShotTable,
  emptyShotTable,
  type ShotFormat,
  type ShotTitles,
  setShotTable,
} from "@/lib/node-flow-shots";
import { openRechargeDialog } from "@/stores/use-recharge-store";
import type { NodeFlowEditor } from "./use-node-flow-editor";

export const NEW_SHOT_TABLE = "new";

type Editor = Pick<NodeFlowEditor, "addNode" | "commit" | "getNewNodeDraft">;

export function useShotTitles(): ShotTitles {
  const { t } = useTranslation("nodeFlow");
  return useMemo(
    () => ({
      image: (number) => t("shots.nodeImage", { number }),
      video: (number) => t("shots.nodeVideo", { number }),
      imageGroup: t("shots.groupImages"),
      videoGroup: t("shots.groupVideos"),
      castSheet: t("shots.castSheet"),
      castReference: t("shots.castReference"),
      stillMotion: t("shots.stillMotion"),
      silence: t("shots.silence"),
      speech: (speaker, line) =>
        t("shots.speech", { speaker, line, interpolation: { escapeValue: false } }),
    }),
    [t],
  );
}

export function useShotTable({
  projectId,
  editor,
  readDocument,
  billed,
  request = requestFlowShots,
}: {
  projectId: string;
  editor: Editor;
  readDocument: () => NodeFlowDocument;
  billed: boolean;
  request?: (input: FlowShotsRequest) => Promise<FlowShotsResponse>;
}) {
  const { t } = useTranslation("nodeFlow");
  const [openId, setOpenId] = useState<string | null>(null);
  const [working, setWorking] = useState<ReadonlySet<string>>(new Set());
  const [errors, setErrors] = useState<Readonly<Record<string, FlowAiErrorState>>>({});
  const shown = useRef(openId);
  shown.current = openId;
  const latest = useRef({ editor, readDocument });
  latest.current = { editor, readDocument };
  const unsaved = useRef(new Map<string, FlowShotsResponse>());
  const titles = useShotTitles();

  const ensureNode = (nodeId: string, script: string): string | null => {
    const { editor: live, readDocument: read } = latest.current;
    if (nodeId !== NEW_SHOT_TABLE) {
      const node = read().nodes.find((item) => item.id === nodeId);
      if (node?.type !== "text") return null;
      if (node.text === script || live.commit((document) => withScript(document, nodeId, script)))
        return nodeId;
      return null;
    }
    const created = live.addNode("text", undefined, [], undefined, t("shots.title"));
    if (!created) return null;
    live.commit((document) => withScript(document, created.id, script));
    setOpenId(created.id);
    return created.id;
  };

  const breakDown = async (nodeId: string, script: string, format: ShotFormat) => {
    if (working.has(nodeId)) return;
    const id = ensureNode(nodeId, script);
    if (!id) {
      toast.error(t("saveConflict"));
      return;
    }
    setErrors(({ [id]: _old, ...rest }) => rest);
    setWorking((current) => new Set(current).add(id));
    try {
      const text = script.trim();
      const response =
        unsaved.current.get(text) ??
        (await request({
          projectId,
          script: text,
          ...(billed && { approvedMicroUsd: FLOW_SHOTS_MICRO_USD }),
        }));
      unsaved.current.set(text, response);
      const table = createShotTable(response, format);
      const saved = latest.current.editor.commit((document) => setShotTable(document, id, table));
      if (!saved) {
        setErrors((current) => ({ ...current, [id]: savingFailed(t("shots.noRoom")) }));
        return;
      }
      unsaved.current.delete(text);
      if (shown.current !== id)
        toast.success(t("shots.ready"), {
          action: { label: t("shots.open"), onClick: () => setOpenId(id) },
        });
    } catch (error) {
      const failure = classifyFlowAiError(error, t("shots.failed"));
      if (failure.kind === "error") failure.message = t("shots.failed");
      if (error instanceof ApiError && error.code === "INSUFFICIENT_BALANCE")
        openRechargeDialog("insufficient_balance");
      if (failure.need) showApiKeyToast(failure.need);
      setErrors((current) => ({ ...current, [id]: failure }));
      if (shown.current !== id) toast.error(failure.message);
    } finally {
      setWorking((current) => new Set([...current].filter((item) => item !== id)));
    }
  };

  const startEmpty = (nodeId: string, script: string, format: ShotFormat) => {
    const id = ensureNode(nodeId, script);
    if (id) latest.current.editor.commit((doc) => setShotTable(doc, id, emptyShotTable(format)));
  };

  const open = useCallback((nodeId: string = NEW_SHOT_TABLE) => setOpenId(nodeId), []);
  const close = useCallback(() => setOpenId(null), []);
  return { openId, open, close, titles, working, errors, breakDown, startEmpty };
}

function savingFailed(message: string): FlowAiErrorState {
  return {
    kind: "error",
    missingKey: false,
    authFailed: false,
    openSettings: false,
    need: null,
    message,
  };
}

function withScript(document: NodeFlowDocument, nodeId: string, script: string): NodeFlowDocument {
  return {
    ...document,
    nodes: document.nodes.map(
      (node): NodeFlowNode => (node.id === nodeId ? { ...node, text: script } : node),
    ),
  };
}

export type ShotTableController = ReturnType<typeof useShotTable>;
