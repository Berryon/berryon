import {
  MAX_NODE_FLOW_PROMPT_LENGTH,
  NANO_BANANA_3_MODEL_ID,
  type NodeFlowImageDraft,
  type NodeFlowImageEdit,
} from "@repo/shared";
import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

const presets = {
  angle: { aspectRatio: "auto", imageSize: "1K" },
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
  low: [0, -45],
} as const;
const directions = ["topLeft", "above", "topRight", "left", "front", "right", "back"] as const;

export function buildImagePreset(
  id: Preset,
  t: import("i18next").TFunction<"nodeFlow">,
  {
    horizontal = 45,
    vertical = 0,
    distance = 100,
    direction = "topLeft",
    temperature = 4500,
    strength = 70,
    description = "",
    draft,
  }: {
    horizontal?: number;
    vertical?: number;
    distance?: number;
    direction?: (typeof directions)[number];
    temperature?: number;
    strength?: number;
    description?: string;
    draft?: string;
  },
) {
  const image = { model: NANO_BANANA_3_MODEL_ID, ...presets[id] };
  const view = (Object.keys(angles) as (keyof typeof angles)[]).find(
    (key) => angles[key][0] === horizontal && angles[key][1] === vertical,
  );
  const prompt =
    id === "angle"
      ? t("aiEdit.anglePrompt", {
          view: view ? t(`aiEdit.${view}`) : t("aiEdit.custom"),
          horizontal,
          vertical,
          distance,
        })
      : id === "relight"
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
  return { image, prompt, view };
}

export function ImageRange({
  label,
  value,
  onChange,
  min,
  max,
  step = 1,
  unit = "%",
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  min: number;
  max: number;
  step?: number;
  unit?: string;
}) {
  return (
    <label className="flex items-center gap-2">
      <span className="min-w-20">{label}</span>
      <input
        type="range"
        aria-label={label}
        aria-valuetext={value + unit}
        className="min-w-0 flex-1 accent-foreground"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(event) => onChange(event.currentTarget.valueAsNumber)}
      />
      <span className="min-w-12 text-right tabular-nums">
        {value}
        {unit}
      </span>
    </label>
  );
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
  if (!Object.hasOwn(presets, operation)) return null;
  const id = operation as Preset;
  const { image, prompt, view } = buildImagePreset(id, t, {
    horizontal,
    vertical,
    distance,
    direction,
    temperature,
    strength,
    description,
    draft: drafts[id],
  });
  const controls = (
    <div className="grid min-w-0 content-center gap-3">
      <div className="text-xs text-muted-foreground">
        Nano Banana 3 · {image.imageSize} ·{" "}
        {image.aspectRatio === "auto" ? t("aiEdit.auto") : image.aspectRatio}
      </div>
      {id === "angle" ? (
        <>
          <div className="grid grid-cols-3 gap-1">
            {(Object.keys(angles) as (keyof typeof angles)[]).map((key) => (
              <Button
                key={key}
                type="button"
                size="sm"
                variant={view === key ? "default" : "outline"}
                aria-pressed={view === key}
                onClick={() => {
                  setHorizontal(angles[key][0]);
                  setVertical(angles[key][1]);
                }}
              >
                {t(`aiEdit.${key}`)}
              </Button>
            ))}
          </div>
          <ImageRange
            label={t("aiEdit.horizontal")}
            value={horizontal}
            onChange={setHorizontal}
            min={-180}
            max={180}
            step={5}
            unit="°"
          />
          <ImageRange
            label={t("aiEdit.vertical")}
            value={vertical}
            onChange={setVertical}
            min={-90}
            max={90}
            step={5}
            unit="°"
          />
          <ImageRange
            label={t("aiEdit.distance")}
            value={distance}
            onChange={setDistance}
            min={50}
            max={200}
            step={5}
          />
          <span className="text-xs text-muted-foreground">{t("aiEdit.angleHint")}</span>
        </>
      ) : id === "relight" ? (
        <>
          <fieldset
            className="grid min-w-0 gap-3 disabled:opacity-50"
            disabled={!!description.trim()}
          >
            <legend className="mb-2">{t("aiEdit.direction")}</legend>
            <div className="flex flex-wrap gap-1">
              {directions.map((key) => (
                <Button
                  key={key}
                  type="button"
                  size="sm"
                  variant={direction === key ? "default" : "outline"}
                  aria-pressed={direction === key}
                  onClick={() => setDirection(key)}
                >
                  {t(`aiEdit.${key}`)}
                </Button>
              ))}
            </div>
            <ImageRange
              label={t("aiEdit.temperature")}
              value={temperature}
              onChange={setTemperature}
              min={2000}
              max={9000}
              step={100}
              unit=" K"
            />
            <ImageRange
              label={t("aiEdit.strength")}
              value={strength}
              onChange={setStrength}
              min={5}
              max={100}
              step={5}
            />
          </fieldset>
          <label htmlFor={fieldId} className="grid min-w-0 gap-1 text-xs text-muted-foreground">
            {t("aiEdit.description")}
            <Input
              id={fieldId}
              className="min-w-0 text-foreground"
              maxLength={300}
              placeholder={t("aiEdit.example")}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
            />
          </label>
        </>
      ) : (
        <label htmlFor={fieldId} className="grid min-w-0 gap-2">
          {t("aiEdit.prompt")}
          <Textarea
            id={fieldId}
            className="min-h-44 resize-y sm:min-h-56"
            maxLength={MAX_NODE_FLOW_PROMPT_LENGTH}
            value={prompt}
            onChange={(event) => setDrafts({ ...drafts, [id]: event.target.value })}
          />
        </label>
      )}
    </div>
  );
  return { image, prompt: prompt.trim(), controls };
}
