import { editableVectorLayerSchema } from "@repo/shared";
import { useId } from "react";
import { useTranslation } from "react-i18next";
import { useEditor, useValue } from "tldraw";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { requestCanvasSave } from "@/lib/canvas-events";
import { sanitizeSerializableMeta } from "@/lib/generation-binding";
import { getVectorStyle, type VectorBoxShape } from "@/lib/shapes/vector-box";

export function VectorLayerPanel() {
  const editor = useEditor();
  const fieldId = useId();
  const { t } = useTranslation("canvas");
  const shape = useValue("vector layer", () => editor.getOnlySelectedShape(), [editor]);
  if (shape?.type !== "vector-box") return null;
  const layer = getVectorStyle(shape as VectorBoxShape);
  const locked = editor.isShapeOrAncestorLocked(shape);
  const update = (patch: Partial<typeof layer>) => {
    if (locked) return;
    const next = editableVectorLayerSchema.safeParse({ ...layer, ...patch });
    if (!next.success) return;
    editor.updateShape({
      id: shape.id,
      type: shape.type,
      meta: sanitizeSerializableMeta({ ...shape.meta, editable: next.data }),
    });
    requestCanvasSave();
  };
  const number = (
    key: string,
    value: number,
    onChange: (value: number) => void,
    min: number,
    max: number,
  ) => (
    <label
      htmlFor={`${fieldId}-${key}`}
      className="grid grid-cols-2 items-center gap-2 text-xs"
      key={key}
    >
      {t(`vectorLayer.${key}`)}
      <Input
        id={`${fieldId}-${key}`}
        className="h-7"
        type="number"
        value={value}
        min={min}
        max={max}
        onChange={(e) => {
          if (e.currentTarget.value !== "") onChange(e.currentTarget.valueAsNumber);
        }}
      />
    </label>
  );
  const gradient = layer.gradient;
  return (
    <fieldset disabled={locked} className="space-y-2">
      <label
        htmlFor={`${fieldId}-color`}
        className="flex items-center justify-between gap-2 text-xs"
      >
        {t("vectorLayer.color")}
        <Input
          type="color"
          className="h-7 w-14 p-1"
          id={`${fieldId}-color`}
          value={layer.color.slice(0, 7)}
          onChange={(e) => update({ color: e.target.value })}
        />
      </label>
      {number("radius", layer.borderRadius, (borderRadius) => update({ borderRadius }), 0, 4096)}
      {number("borderWidth", layer.borderWidth, (borderWidth) => update({ borderWidth }), 0, 512)}
      <label
        htmlFor={`${fieldId}-border-color`}
        className="flex items-center justify-between gap-2 text-xs"
      >
        {t("vectorLayer.borderColor")}
        <Input
          type="color"
          className="h-7 w-14 p-1"
          id={`${fieldId}-border-color`}
          value={layer.borderColor.slice(0, 7)}
          onChange={(e) => update({ borderColor: e.target.value })}
        />
      </label>
      <Select
        disabled={locked}
        value={gradient?.kind ?? "none"}
        onValueChange={(kind) =>
          update({
            gradient:
              kind === "none"
                ? undefined
                : {
                    kind: kind as "linear" | "radial",
                    angle: gradient?.angle ?? 0,
                    stops: gradient?.stops ?? [
                      { color: layer.color, offset: 0 },
                      { color: "#ffffff", offset: 1 },
                    ],
                  },
          })
        }
      >
        <SelectTrigger className="h-8" aria-label={t("vectorLayer.gradient")}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {["none", "linear", "radial"].map((kind) => (
            <SelectItem key={kind} value={kind}>
              {t(`vectorLayer.${kind}`)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {gradient && (
        <>
          {gradient.kind === "linear" &&
            number(
              "angle",
              gradient.angle,
              (angle) => update({ gradient: { ...gradient, angle } }),
              -360,
              360,
            )}
          <div className="flex flex-wrap gap-1">
            {gradient.stops.map((stop, index) => (
              <Input
                // biome-ignore lint/suspicious/noArrayIndexKey: fixed provider gradient stops have no identity and are not reordered
                key={index}
                type="color"
                className="h-7 w-10 p-1"
                aria-label={t("vectorLayer.stop", { index: index + 1 })}
                value={stop.color.slice(0, 7)}
                onChange={(e) =>
                  update({
                    gradient: {
                      ...gradient,
                      stops: gradient.stops.map((s, i) =>
                        i === index ? { ...s, color: e.target.value } : s,
                      ),
                    },
                  })
                }
              />
            ))}
          </div>
        </>
      )}
      <label
        htmlFor={`${fieldId}-shadow`}
        className="flex items-center justify-between gap-2 text-xs"
      >
        {t("vectorLayer.shadow")}
        <Switch
          id={`${fieldId}-shadow`}
          checked={!!layer.shadow}
          onCheckedChange={(enabled) =>
            update({
              shadow: enabled
                ? { x: 0, y: 4, blur: 8, spread: 0, color: "#00000080", inset: false }
                : undefined,
            })
          }
        />
      </label>
      {layer.shadow && (
        <>
          {(["x", "y", "blur", "spread"] as const).map((key) =>
            number(
              key,
              layer.shadow![key],
              (value) => update({ shadow: { ...layer.shadow!, [key]: value } }),
              key === "blur" ? 0 : -512,
              512,
            ),
          )}
          <label
            htmlFor={`${fieldId}-shadow-color`}
            className="flex items-center justify-between gap-2 text-xs"
          >
            {t("vectorLayer.shadowColor")}
            <Input
              type="color"
              className="h-7 w-14 p-1"
              id={`${fieldId}-shadow-color`}
              value={layer.shadow.color.slice(0, 7)}
              onChange={(e) => update({ shadow: { ...layer.shadow!, color: e.target.value } })}
            />
          </label>
        </>
      )}
    </fieldset>
  );
}
