import {
  getImageModelConfig,
  type NodeFlowImageDraft,
  type NodeFlowNode,
  resolveImageOutputCount,
} from "@repo/shared";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { NODE_FLOW_IMAGE_MODELS } from "@/lib/node-flow-image-models";
import { imageModelQuote } from "@/lib/node-flow-model-quote";
import { useNodeFlowUI } from "./context";
import { NodeFlowModelPicker } from "./model-picker";

export function NodeFlowImageModelSelector({
  nodeId,
  model,
  count,
  referenceImageCount,
  currentMicroUsd,
  disabled,
}: {
  nodeId: string;
  model: NodeFlowImageDraft["model"];
  count: NodeFlowNode["draft"]["count"];
  referenceImageCount: number;
  currentMicroUsd: number | null;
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
        if (option.id === model) return currentMicroUsd;
        const candidate = ui.getImageModelDraft(option.id, count);
        return candidate ? imageModelQuote(candidate, referenceImageCount) : null;
      }}
      onChange={(option) => {
        const candidate = ui.getImageModelDraft(option.id, count);
        if (!candidate || disabled) return;
        ui.onSelectImageModel(nodeId, option.id);
        // A fixed-output model can display four images while preserving the user's
        // preferred count for other models. Compare what will actually be generated.
        const nextCount = resolveImageOutputCount(option, candidate.count);
        if (nextCount !== resolveImageOutputCount(current, count))
          toast.info(t("modelMenu.countChanged", { model: option.name, count: nextCount }), {
            id: `node-flow-model-switch-${nodeId}`,
          });
      }}
    />
  );
}
