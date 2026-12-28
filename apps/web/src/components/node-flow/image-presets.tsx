import {
  MAX_NODE_FLOW_PROMPT_LENGTH,
  NANO_BANANA_3_MODEL_ID,
  type NodeFlowImageDraft,
  type NodeFlowImageEdit,
} from "@repo/shared";
import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ToolChoices, ToolField, ToolRange, toolTextareaClass } from "./media-tool-dialog";

const presets = {
  relight: { aspectRatio: "auto", imageSize: "1K" },
  storyboard: { aspectRatio: "16:9", imageSize: "2K" },
  turnaround: { aspectRatio: "3:2", imageSize: "2K" },
} as const satisfies Record<string, Omit<NodeFlowImageDraft, "model">>;

type Preset = keyof typeof presets;
export const imagePresets = Object.keys(presets) as Preset[];
const angles = {
  front: [0, 0],
  left: [-90, 0],
  right: [90, 0],
  back: [180, 0],
  high: [0, 60],
  low: [0, -30],
} as const;
const directions = ["topLeft", "above", "topRight", "left", "front", "right", "back"] as const;

export function buildImagePreset(
  id: Preset,
  t: import("i18next").TFunction<"nodeFlow">,
  {
    direction = "topLeft",
    temperature = 4500,
    strength = 70,
    description = "",
    draft,
  }: {
    direction?: (typeof directions)[number];
    temperature?: number;
    strength?: number;
    description?: string;
    draft?: string;
  },
) {
  const image = { model: NANO_BANANA_3_MODEL_ID, ...presets[id] };
  const prompt =
    id === "relight"
      ? t("aiEdit.relightPrompt", {
          lighting:
            description.trim() ||
            t("aiEdit.lighting", {
              direction: t(`aiEdit.${direction}`),
              temperature,
              strength,
            }),
        })
      : (draft ?? t(`aiEdit.${id}Prompt`));
  return { image, prompt };
}

export function useImagePreset(operation: NodeFlowImageEdit["operation"] | Preset) {
  const { t } = useTranslation("nodeFlow");
  const fieldId = useId();
  const [horizontal, setHorizontal] = useState(45);
  const [vertical, setVertical] = useState(0);
  const [distance, setDistance] = useState(100);
  const [direction, setDirection] = useState<(typeof directions)[number]>("topLeft");
  const [temperature, setTemperature] = useState(4500);
  const [strength, setStrength] = useState(70);
  const [description, setDescription] = useState("");
  const [drafts, setDrafts] = useState<Partial<Record<Preset, string>>>({});
  if (operation === "angle") {
    const view = (Object.keys(angles) as (keyof typeof angles)[]).find(
      (key) => angles[key][0] === horizontal && angles[key][1] === vertical,
    );
    return {
      angle: { horizontal, vertical, distance },
      controls: (
        <>
          <ToolChoices
            value={view}
            onChange={(key) => {
              setHorizontal(angles[key][0]);
              setVertical(angles[key][1]);
            }}
            options={(Object.keys(angles) as (keyof typeof angles)[]).map((key) => ({
              value: key,
              label: t(`aiEdit.${key}`),
            }))}
          />
          <ToolRange
            label={t("aiEdit.horizontal")}
            value={horizontal}
            onChange={setHorizontal}
            min={-180}
            max={180}
            step={5}
            format={(value) => `${value}°`}
          />
          <ToolRange
            label={t("aiEdit.vertical")}
            value={vertical}
            onChange={setVertical}
            min={-30}
            max={90}
            step={5}
            format={(value) => `${value}°`}
          />
          <ToolRange
            label={t("aiEdit.distance")}
            value={distance}
            onChange={setDistance}
            min={50}
            max={200}
            step={5}
          />
        </>
      ),
    };
  }
  if (!Object.hasOwn(presets, operation)) return null;
  const id = operation as Preset;
  const { image, prompt } = buildImagePreset(id, t, {
    direction,
    temperature,
    strength,
    description,
    draft: drafts[id],
  });
  const controls =
    id === "relight" ? (
      <>
        <fieldset
          className="grid min-w-0 gap-5 disabled:opacity-50"
          disabled={!!description.trim()}
        >
          <ToolField label={t("aiEdit.direction")}>
            <ToolChoices
              value={direction}
              onChange={setDirection}
              options={directions.map((key) => ({ value: key, label: t(`aiEdit.${key}`) }))}
            />
          </ToolField>
          <ToolRange
            label={t("aiEdit.temperature")}
            value={temperature}
            onChange={setTemperature}
            min={2000}
            max={9000}
            step={100}
            format={(value) => `${value} K`}
          />
          <ToolRange
            label={t("aiEdit.strength")}
            value={strength}
            onChange={setStrength}
            min={5}
            max={100}
            step={5}
          />
        </fieldset>
        <ToolField label={t("aiEdit.description")} htmlFor={fieldId}>
          <Input
            id={fieldId}
            className="h-9 min-w-0 text-sm"
            maxLength={300}
            placeholder={t("aiEdit.example")}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
          />
        </ToolField>
      </>
    ) : (
      <ToolField label={t("aiEdit.prompt")} htmlFor={fieldId}>
        <Textarea
          id={fieldId}
          className={`${toolTextareaClass} min-h-64`}
          maxLength={MAX_NODE_FLOW_PROMPT_LENGTH}
          value={prompt}
          onChange={(event) => setDrafts({ ...drafts, [id]: event.target.value })}
        />
      </ToolField>
    );
  return { image, prompt: prompt.trim(), controls };
}
