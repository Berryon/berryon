import {
  canUseModelWithPlan,
  getImageModelConfig,
  getRequiredPlanTierForModel,
  type NodeFlowImageDraft,
  type NodeFlowNode,
} from "@repo/shared";
import { useTranslation } from "react-i18next";
import { NODE_FLOW_IMAGE_CATALOG } from "@/lib/node-flow-image-models";
import { resolveNodeFlowImageGeneration } from "@/lib/node-flow-image-settings";
import { useNodeFlowUI } from "./context";
import { NodeFlowImageModelMenu, type NodeFlowImageModelOption } from "./image-model-menu";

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
  const options = NODE_FLOW_IMAGE_CATALOG.map((entry): NodeFlowImageModelOption => {
    let unavailableReason: string | undefined;
    if (!("model" in entry)) unavailableReason = t("modelMenu.unavailable");
    else if ("pending" in entry) unavailableReason = t("modelMenu.parametersPending");
    else {
      const required = getRequiredPlanTierForModel(entry.model);
      if (required !== "free" && ui.planTier === undefined)
        unavailableReason = t("modelMenu.checkingAccess");
      else if (ui.planTier && !canUseModelWithPlan(ui.planTier, entry.model))
        unavailableReason = t("modelMenu.planUnavailable");
      else {
        const candidate = ui.getImageModelDraft(entry.model, count);
        if (!candidate) unavailableReason = t("modelMenu.parametersPending");
        else {
          try {
            resolveNodeFlowImageGeneration({ draft: { prompt: "", ...candidate } }, 0);
          } catch {
            unavailableReason = t("modelMenu.singleOnly");
          }
        }
      }
    }
    return {
      id: entry.id,
      name: t(`models.${entry.name}`),
      icon: `/assets/node-flow/source-${entry.icon}.svg`,
      ...("resolution" in entry && { resolution: entry.resolution }),
      ...("tag" in entry && {
        tag: { kind: entry.tag, label: t(`modelMenu.${entry.tag}`) },
      }),
      ...("descriptor" in entry && { descriptor: t(`modelMenu.${entry.descriptor}`) }),
      unavailableReason,
    };
  });
  const selected = NODE_FLOW_IMAGE_CATALOG.find(
    (entry) => "model" in entry && entry.model === model,
  );
  return (
    <NodeFlowImageModelMenu
      selectedId={selected?.id ?? model}
      label={getImageModelConfig(model).name}
      options={options}
      disabled={disabled}
      onChange={(id) => {
        const entry = NODE_FLOW_IMAGE_CATALOG.find((item) => item.id === id);
        const option = options.find((item) => item.id === id);
        if (entry && "model" in entry && !disabled && option && !option.unavailableReason)
          ui.onSelectImageModel(nodeId, entry.model);
      }}
    />
  );
}
