import { getImageModelConfig, type NodeFlowImageDraft, type NodeFlowNode } from "@repo/shared";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { NODE_FLOW_IMAGE_MODELS } from "@/lib/node-flow-image-models";
import { resolveNodeFlowImageGeneration } from "@/lib/node-flow-image-settings";
import { useNodeFlowUI } from "./context";
import { NodeFlowModelPicker } from "./model-picker";

export function NodeFlowImageModelSelector({
  nodeId,
  model,
  count,
  disabled,
}: {
  nodeId: string;
  model: NodeFlowImageDraft["model"];
  count: NodeFlowNode["draft"]["count"];
  disabled: boolean;
}) {
  const { t } = useTranslation("nodeFlow");
  const ui = useNodeFlowUI();
  const current = getImageModelConfig(model);
  // A legacy node can hold a model the node canvas no longer offers; keep it visible as selected.
  const models = NODE_FLOW_IMAGE_MODELS.some((item) => item.id === model)
    ? NODE_FLOW_IMAGE_MODELS
    : [current, ...NODE_FLOW_IMAGE_MODELS];
  return (
    <NodeFlowModelPicker
      kind="image"
      current={current}
      models={models}
      disabled={disabled}
      label={t("modelMenu.label")}
      quoteMicroUsd={(option) => {
        const candidate = ui.getImageModelDraft(option.id, count);
        if (!candidate) return null;
        try {
          return resolveNodeFlowImageGeneration(
            { draft: { prompt: "", count: candidate.count, image: candidate.image } },
            0,
          ).microUsd;
        } catch {
          return null;
        }
      }}
      onChange={(option) => {
        const candidate = ui.getImageModelDraft(option.id, count);
        if (!candidate || disabled) return;
        ui.onSelectImageModel(nodeId, option.id);
        // One-image models cannot keep a 2x/4x count; say so instead of changing it silently.
        if (candidate.count !== count && !option.fixedOutputCount)
          toast.info(t("modelMenu.countChanged", { model: option.name, count: candidate.count }), {
            id: `node-flow-model-switch-${nodeId}`,
          });
      }}
    />
  );
}
