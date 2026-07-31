import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { getModelDescriptionKey } from "@/lib/model-display";
import { getModelIcon } from "@/lib/model-icons";
import { getImageModelConfig } from "@repo/shared";
import { useTranslation } from "react-i18next";
import { ANNOTATION_EDIT_MODEL_IDS, type AnnotationEditModelId } from "./annotation-edit-utils";

export function AnnotationEditModelSelect({
  value,
  disabled,
  onChange,
}: {
  value: AnnotationEditModelId;
  disabled: boolean;
  onChange: (value: AnnotationEditModelId) => void;
}) {
  const { t } = useTranslation("canvas");
  const selectedModel = getImageModelConfig(value);
  const SelectedIcon = getModelIcon(value, selectedModel.provider).Color;

  return (
    <Select
      value={value}
      disabled={disabled}
      onValueChange={(modelId) => onChange(modelId as AnnotationEditModelId)}
    >
      <SelectTrigger
        aria-label={t("annotationEdit.model")}
        className="h-9 w-[172px] gap-2 rounded-full border-0 bg-muted/70 px-3 text-xs shadow-none hover:bg-accent focus:ring-1"
      >
        <SelectedIcon size={15} className="shrink-0" />
        <SelectValue>{selectedModel.name}</SelectValue>
      </SelectTrigger>
      <SelectContent
        side="top"
        align="end"
        sideOffset={8}
        className="z-[300] w-[280px] rounded-[12px] border-border/80 bg-popover/95 shadow-[0_20px_50px_rgba(0,0,0,0.42)] backdrop-blur-xl"
      >
        {ANNOTATION_EDIT_MODEL_IDS.map((modelId) => {
          const model = getImageModelConfig(modelId);
          const Icon = getModelIcon(modelId, model.provider).Color;
          const descriptionKey = getModelDescriptionKey(model);
          return (
            <SelectItem
              key={modelId}
              value={modelId}
              textValue={model.name}
              className="rounded-[8px] py-2"
            >
              <span className="flex min-w-0 items-center gap-2.5">
                <Icon size={17} className="shrink-0" />
                <span className="min-w-0">
                  <span className="block truncate text-xs font-medium">{model.name}</span>
                  {descriptionKey ? (
                    <span className="mt-0.5 block truncate text-[10px] text-muted-foreground">
                      {t(descriptionKey)}
                    </span>
                  ) : null}
                </span>
              </span>
            </SelectItem>
          );
        })}
      </SelectContent>
    </Select>
  );
}
