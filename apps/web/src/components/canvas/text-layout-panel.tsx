import { BRAND_FONTS } from "@repo/shared";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { type TLTextShape, useEditor, useValue } from "tldraw";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { loadBrandFont } from "@/lib/brand-fonts";
import { requestCanvasSave } from "@/lib/canvas-events";
import { sanitizeSerializableMeta } from "@/lib/generation-binding";
import {
  defaultTextLayout,
  getTextLayout,
  supportedWeight,
  type TextLayout,
  textLayoutSchema,
} from "@/lib/shapes/text/text-layout";

export function TextLayoutPanel() {
  const editor = useEditor();
  const { t } = useTranslation("canvas");
  const selected = useValue("text layout selection", () => editor.getSelectedShapes(), [editor]);
  const [loading, setLoading] = useState(false);
  const texts = selected.filter((s): s is TLTextShape => s.type === "text");
  const fontKey = [...new Set(texts.map((s) => getTextLayout(s)?.fontId).filter(Boolean))]
    .sort()
    .join(",");
  const [fontStatus, setFontStatus] = useState("loading");
  const [fontAttempt, setFontAttempt] = useState(0);
  // biome-ignore lint/correctness/useExhaustiveDependencies: the retry counter intentionally repeats a failed font request
  useEffect(() => {
    let cancelled = false;
    setFontStatus("loading");
    const fonts = fontKey
      .split(",")
      .filter(Boolean)
      .map((id) => textLayoutSchema.shape.fontId.parse(id));
    void Promise.all(fonts.map(loadBrandFont)).then(
      () => {
        if (!cancelled) setFontStatus("ready");
      },
      () => {
        if (!cancelled) setFontStatus("error");
      },
    );
    return () => {
      cancelled = true;
    };
  }, [fontKey, fontAttempt]);
  if (!texts.length || texts.length !== selected.length) return null;
  const layout = getTextLayout(texts[0]);
  const locked = texts.some((shape) => editor.isShapeOrAncestorLocked(shape));
  const update = (patch: Partial<TextLayout>) => {
    if (editor.isDisposed) return;
    const current = texts
      .map((s) => editor.getShape<TLTextShape>(s.id))
      .filter((s): s is TLTextShape => !!s);
    if (current.some((s) => editor.isShapeOrAncestorLocked(s))) return;
    editor.markHistoryStoppingPoint();
    editor.run(() => {
      for (const shape of current) {
        const existing = getTextLayout(shape) ?? defaultTextLayout;
        const next = textLayoutSchema.safeParse({ ...existing, ...patch });
        if (!next.success) continue;
        next.data.fontWeight = supportedWeight(next.data.fontId, next.data.fontWeight);
        editor.updateShape({
          id: shape.id,
          type: "text",
          meta: sanitizeSerializableMeta({ ...shape.meta, textLayout: next.data }),
        });
      }
    });
    requestCanvasSave();
  };
  if (!layout)
    return (
      <Button disabled={locked} onClick={() => update(defaultTextLayout)}>
        {t("textLayout.enable")}
      </Button>
    );
  const shared = (key: keyof TextLayout) =>
    texts.every((s) => getTextLayout(s)?.[key] === layout[key]);
  const changeFont = async (fontId: string) => {
    const parsed = textLayoutSchema.shape.fontId.safeParse(fontId);
    if (!parsed.success) return;
    setLoading(true);
    try {
      await loadBrandFont(parsed.data);
      update({ fontId: parsed.data });
    } catch {
      toast.error(t("textLayout.fontFailed"));
    } finally {
      setLoading(false);
    }
  };
  const numeric = (
    key: "fontSize" | "fontWeight" | "lineHeight" | "letterSpacing" | "strokeWidth" | "shadowBlur",
    min: number,
    max: number,
    step = 1,
  ) => {
    let value: number | string = shared(key) ? layout[key] : "";
    const scaled = ["fontSize", "letterSpacing", "strokeWidth", "shadowBlur"].includes(key);
    if (scaled) {
      const size = layout[key] * texts[0].props.scale;
      value = texts.every((s) => (getTextLayout(s)?.[key] ?? 0) * s.props.scale === size)
        ? Math.round(size * 100) / 100
        : "";
    }
    return (
      <label
        className="grid grid-cols-[1fr_88px] items-center gap-2 text-xs text-muted-foreground"
        key={key}
        htmlFor={`text-layout-${key}`}
      >
        {t(`textLayout.${key}`)}
        <Input
          key={`${texts.map((s) => s.id).join()}-${value}`}
          id={`text-layout-${key}`}
          type="number"
          className="h-8"
          aria-label={t(`textLayout.${key}`)}
          defaultValue={value}
          min={min}
          max={max}
          step={step}
          placeholder={t("textLayout.mixed")}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === "Enter") e.currentTarget.blur();
          }}
          onBlur={(e) => {
            const n = Number(e.currentTarget.value);
            if (!e.currentTarget.value || !Number.isFinite(n) || n < min || n > max) {
              e.currentTarget.value = String(value);
              return;
            }
            if (scaled) {
              const current = texts.map((s) => editor.getShape<TLTextShape>(s.id));
              if (current.some((s) => !s || editor.isShapeOrAncestorLocked(s))) return;
              const patches = current.map((s) => {
                const next = textLayoutSchema.safeParse({
                  ...(getTextLayout(s!) ?? defaultTextLayout),
                  [key]: n / s!.props.scale,
                });
                return next.success
                  ? {
                      id: s!.id,
                      type: "text" as const,
                      meta: sanitizeSerializableMeta({ ...s!.meta, textLayout: next.data }),
                    }
                  : null;
              });
              if (patches.some((s) => !s)) {
                e.currentTarget.value = String(value);
                return;
              }
              editor.markHistoryStoppingPoint();
              editor.updateShapes(patches.filter((s) => s !== null));
              requestCanvasSave();
            } else update({ [key]: n });
          }}
        />
      </label>
    );
  };
  return (
    <div className="mt-3 min-h-0 overflow-y-auto border-t border-border px-1 pt-3 pb-1">
      <fieldset
        disabled={locked || loading}
        className="min-w-0 space-y-2"
        data-testid="text-layout-panel"
      >
        <legend className="px-1 text-sm font-medium">{t("textLayout.title")}</legend>
        {fontStatus !== "ready" && (
          <p role="status" className="text-xs text-muted-foreground">
            {t(fontStatus === "error" ? "textLayout.fontFailed" : "textLayout.fontLoading")}
            {fontStatus === "error" && (
              <Button size="sm" variant="ghost" onClick={() => setFontAttempt((n) => n + 1)}>
                {t("textLayout.retryFont")}
              </Button>
            )}
          </p>
        )}
        <Select value={shared("fontId") ? layout.fontId : ""} onValueChange={changeFont}>
          <SelectTrigger className="h-8" aria-label={t("textLayout.font")}>
            <SelectValue placeholder={t("textLayout.mixed")} />
          </SelectTrigger>
          <SelectContent>
            {BRAND_FONTS.map((font) => (
              <SelectItem key={font.id} value={font.id}>
                {font.familyName}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {numeric("fontSize", 1, 2048)}
        {numeric("fontWeight", 100, 900, 100)}
        <label className="flex items-center justify-between text-xs text-muted-foreground">
          {t("textLayout.color")}
          <input
            type="color"
            aria-label={t("textLayout.color")}
            className="h-8 w-16 bg-background"
            value={layout.color}
            onChange={(e) => update({ color: e.target.value })}
          />
        </label>
        <Select
          value={
            texts.every((s) => s.props.textAlign === texts[0].props.textAlign)
              ? texts[0].props.textAlign
              : ""
          }
          onValueChange={(value) => {
            if (value !== "start" && value !== "middle" && value !== "end") return;
            editor.markHistoryStoppingPoint();
            editor.updateShapes(
              texts.map((s) => ({ id: s.id, type: "text" as const, props: { textAlign: value } })),
            );
            requestCanvasSave();
          }}
        >
          <SelectTrigger className="h-8" aria-label={t("textLayout.align")}>
            <SelectValue placeholder={t("textLayout.mixed")} />
          </SelectTrigger>
          <SelectContent>
            {(["start", "middle", "end"] as const).map((v) => (
              <SelectItem key={v} value={v}>
                {t(`textLayout.${v}`)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {numeric("lineHeight", 0.5, 5, 0.1)}
        {numeric("letterSpacing", -100, 500, 0.5)}
        <Select
          value={texts[0].props.autoSize ? "auto" : "fixed"}
          onValueChange={(v) => {
            editor.markHistoryStoppingPoint();
            editor.updateShapes(
              texts.map((s) => ({
                id: s.id,
                type: "text" as const,
                props: {
                  autoSize: v === "auto",
                  w: editor.getShapeGeometry(s).bounds.w / s.props.scale,
                },
              })),
            );
            requestCanvasSave();
          }}
        >
          <SelectTrigger className="h-8" aria-label={t("textLayout.box")}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="auto">{t("textLayout.autoWidth")}</SelectItem>
            <SelectItem value="fixed">{t("textLayout.autoHeight")}</SelectItem>
          </SelectContent>
        </Select>
        <details>
          <summary className="cursor-pointer py-1 text-xs text-muted-foreground">
            {t("textLayout.effects")}
          </summary>
          <div className="space-y-2 pt-2">
            {numeric("strokeWidth", 0, 30)}
            <input
              type="color"
              aria-label={t("textLayout.strokeColor")}
              value={layout.strokeColor}
              onChange={(e) => update({ strokeColor: e.target.value })}
            />
            {numeric("shadowBlur", 0, 100)}
          </div>
        </details>
        <p className="text-[11px] leading-4 text-muted-foreground">{t("textLayout.resizeHint")}</p>
      </fieldset>
    </div>
  );
}
