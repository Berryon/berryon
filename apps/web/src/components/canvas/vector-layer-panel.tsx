import { useId, useState } from "react";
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
import { isComposingKey } from "@/lib/ime-keyboard";
import {
  canvasVectorStyleSchema,
  getVectorStyle,
  type VectorBoxShape,
} from "@/lib/shapes/vector-box";

function radiusPatch(text: string) {
  const parts = text.trim().split(/[\s,，]+/);
  if (!parts.every((part) => /^(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(part))) return;
  const values = parts.map(Number);
  if (values.length === 1) return { borderRadius: values[0], borderRadiusCorners: undefined };
  const corners = canvasVectorStyleSchema.shape.borderRadiusCorners.safeParse(values);
  if (corners.success) return { borderRadiusCorners: corners.data };
}

export function VectorLayerPanel() {
  const editor = useEditor();
  const fieldId = useId();
  const [invalidRadius, setInvalidRadius] = useState(false);
  const { t } = useTranslation("canvas");
  const shape = useValue("vector layer", () => editor.getOnlySelectedShape(), [editor]);
  if (shape?.type !== "vector-box") return null;
  const layer = getVectorStyle(shape as VectorBoxShape);
  const locked = editor.isShapeOrAncestorLocked(shape);
  const update = (patch: Partial<typeof layer>) => {
    if (locked) return false;
    const next = canvasVectorStyleSchema.safeParse({ ...layer, ...patch });
    if (!next.success) return false;
    editor.updateShape({
      id: shape.id,
      type: shape.type,
      meta: sanitizeSerializableMeta({ ...shape.meta, editable: next.data }),
    });
    requestCanvasSave();
    return true;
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
  const radius = layer.borderRadiusCorners?.join(" ") ?? String(layer.borderRadius);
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
      <label
        htmlFor={`${fieldId}-radius`}
        className="group grid grid-cols-2 items-center gap-2 text-xs"
      >
        {t("vectorLayer.radius")}
        <Input
          key={`${shape.id}/${radius}`}
          id={`${fieldId}-radius`}
          className="h-7"
          defaultValue={radius}
          aria-invalid={invalidRadius}
          aria-describedby={`${fieldId}-radius-hint`}
          onChange={() => setInvalidRadius(false)}
          onBlur={(event) => {
            const text = event.currentTarget.value;
            if (text === radius) return;
            const patch = radiusPatch(text);
            setInvalidRadius(!patch || !update(patch));
          }}
          onKeyDown={(event) => {
            if (isComposingKey(event.nativeEvent)) return;
            if (event.key === "Escape") {
              event.currentTarget.value = radius;
              setInvalidRadius(false);
            }
            if (event.key === "Escape" || event.key === "Enter") {
              event.preventDefault();
              event.currentTarget.blur();
            }
          }}
        />
        <span
          id={`${fieldId}-radius-hint`}
          className={`col-span-2 text-muted-foreground ${invalidRadius ? "" : "hidden group-focus-within:block"}`}
        >
          {t("vectorLayer.radiusHint")}
        </span>
      </label>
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
