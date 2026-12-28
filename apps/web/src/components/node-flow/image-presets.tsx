import {
  NANO_BANANA_3_MODEL_ID,
  type NodeFlowImageDraft,
  type NodeFlowImageEdit,
} from "@repo/shared";
import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { AngleOrbit } from "./angle-orbit";
import type { CameraAngle } from "./camera-angle";
import { kelvinTrack, type LightDirection, lightHint } from "./light-hint";
import { LightPad } from "./light-pad";
import { ToolChoices, ToolField, ToolRange, toolTextareaClass } from "./media-tool-dialog";
import { CharacterVisual, StoryboardVisual } from "./preset-visuals";

const MAX_NOTE_LENGTH = 600;
const TEMPERATURE = { min: 2000, max: 9000 };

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

export function buildImagePreset(
  id: Preset,
  t: import("i18next").TFunction<"nodeFlow">,
  {
    direction = "topLeft",
    temperature = 4500,
    strength = 70,
    description = "",
    note = "",
  }: {
    direction?: LightDirection;
    temperature?: number;
    strength?: number;
    description?: string;
    note?: string;
  },
) {
  const image = { model: NANO_BANANA_3_MODEL_ID, ...presets[id] };
  const detail = note.trim();
  const base =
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
      : t(`aiEdit.${id}Prompt`);
  const prompt =
    detail && id !== "relight" ? `${base}\n${t(`aiEdit.${id}Note`, { note: detail })}` : base;
  return { image, prompt };
}

export function useImagePreset(
  operation: NodeFlowImageEdit["operation"] | Preset,
  { image: picture, disabled }: { image: string; disabled: boolean },
) {
  const { t } = useTranslation("nodeFlow");
  const fieldId = useId();
  const [camera, setCamera] = useState<CameraAngle>({ horizontal: 45, vertical: 0, distance: 100 });
  const [direction, setDirection] = useState<LightDirection>("topLeft");
  const [temperature, setTemperature] = useState(4500);
  const [strength, setStrength] = useState(70);
  const [description, setDescription] = useState("");
  const [note, setNote] = useState("");
  if (operation === "angle") {
    const names = Object.keys(angles) as (keyof typeof angles)[];
    const view = names.find(
      (key) => angles[key][0] === camera.horizontal && angles[key][1] === camera.vertical,
    );
    return {
      angle: camera,
      controls: (
        <>
          <AngleOrbit image={picture} camera={camera} disabled={disabled} onChange={setCamera} />
          <ToolChoices
            value={view}
            onChange={(key) =>
              setCamera({ ...camera, horizontal: angles[key][0], vertical: angles[key][1] })
            }
            options={names.map((key) => ({ value: key, label: t(`aiEdit.${key}`) }))}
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
    note,
  });
  const described = Boolean(description.trim());
  if (id === "relight")
    return {
      image,
      prompt: prompt.trim(),
      hint: described ? null : lightHint(direction, temperature, strength),
      controls: (
        <>
          <fieldset className="grid min-w-0 gap-5 disabled:opacity-50" disabled={described}>
            <LightPad
              image={picture}
              value={direction}
              temperature={temperature}
              disabled={disabled || described}
              onChange={setDirection}
            />
            <ToolRange
              label={t("aiEdit.temperature")}
              value={temperature}
              onChange={setTemperature}
              {...TEMPERATURE}
              step={100}
              track={kelvinTrack(TEMPERATURE.min, TEMPERATURE.max)}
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
      ),
    };
  return {
    image,
    prompt: prompt.trim(),
    controls: (
      <>
        <div className="grid gap-2">
          {id === "storyboard" ? <StoryboardVisual image={picture} /> : <CharacterVisual />}
          <p className="text-center text-xs text-muted-foreground">{t(`aiEdit.${id}Result`)}</p>
        </div>
        <ToolField label={t(`aiEdit.${id}Field`)} htmlFor={fieldId}>
          <Textarea
            id={fieldId}
            className={toolTextareaClass}
            maxLength={MAX_NOTE_LENGTH}
            placeholder={t(`aiEdit.${id}Example`)}
            value={note}
            onChange={(event) => setNote(event.target.value)}
          />
        </ToolField>
      </>
    ),
  };
}
