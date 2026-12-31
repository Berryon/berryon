import type { NodeFlowNode } from "@repo/shared";
import { useCallback, useRef } from "react";
import { useTranslation } from "react-i18next";
import { useAssetUpload } from "@/components/assets/asset-upload";
import { nodeFlowUploadType } from "@/pages/node-flow/node-flow-upload-batch";
import type { NodeFlowEditor } from "@/pages/node-flow/use-node-flow-editor";

export const FLOW_AGENT_UPLOAD_ACCEPT = "image/*,video/*";

export type FlowAgentUploadResult = Pick<NodeFlowNode, "id" | "title">;

export function useFlowAgentUploads({
  scope,
  addNode,
}: {
  scope: string | null;
  addNode: NodeFlowEditor["addNode"];
}) {
  const { t } = useTranslation("nodeFlow");
  const added = useRef<FlowAgentUploadResult | null>(null);
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const files = useRef(new Map<string, File>());
  const { handleFiles } = useAssetUpload({
    accept: FLOW_AGENT_UPLOAD_ACCEPT,
    shrinkImages: true,
    scopeKey: scope,
    onUploaded: (asset) => {
      const type = nodeFlowUploadType(asset.type);
      if (!asset.r2Url || !type || type === "audio") throw new Error(t("assets.uploadFailed"));
      const media = {
        id: asset.id,
        url: asset.r2Url,
        width: asset.width ?? undefined,
        height: asset.height ?? undefined,
        ...(asset.duration && asset.duration > 0 && { duration: asset.duration }),
      };
      const node = addNode(type, undefined, [], media, asset.title, "output", "preserve");
      if (!node) throw new Error(t("assets.uploadNotApplied"));
      added.current = { id: node.id, title: node.title };
    },
  });
  const run = useRef(handleFiles);
  run.current = handleFiles;

  const upload = useCallback((id: string, file: File): Promise<FlowAgentUploadResult | null> => {
    files.current.set(id, file);
    const attempt = queue.current.then(async () => {
      added.current = null;
      await run.current([file] as unknown as FileList);
      const result: FlowAgentUploadResult | null = added.current;
      if (result) files.current.delete(id);
      return result;
    });
    queue.current = attempt.catch(() => null);
    return attempt;
  }, []);

  return {
    upload,
    fileFor: useCallback((id: string) => files.current.get(id), []),
  };
}
