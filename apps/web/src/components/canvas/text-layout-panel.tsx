import { SlidersHorizontalIcon } from "@phosphor-icons/react";
import { BRAND_FONTS } from "@repo/shared";
import { useEffect, useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { FONT_SIZES, getDefaultColorTheme, type TLTextShape, useEditor, useValue } from "tldraw";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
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
import { isComposingKey } from "@/lib/ime-keyboard";
import {
  defaultTextLayout,
  getTextLayout,
  supportedWeight,
  type TextLayout,
  textLayoutSchema,
} from "@/lib/shapes/text/text-layout";

export function TextLayoutPanel({ compact = false }: { compact?: boolean } = {}) {
  const fieldId = useId();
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
        const existing = getTextLayout(shape) ?? {
          ...defaultTextLayout,
          fontSize: FONT_SIZES[shape.props.size],
          color: getDefaultColorTheme({ isDarkMode: editor.user.getIsDarkMode() })[
            shape.props.color
          ].solid,
        };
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
  const shared = (key: keyof TextLayout) =>
    texts.every((s) => getTextLayout(s)?.[key] === layout?.[key]);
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
  if (!layout || texts.some((s) => !getTextLayout(s)))
    return <NativeTextControls texts={texts} locked={locked || loading} onFont={changeFont} />;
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
        className="grid min-w-0 gap-1.5 text-[11px] text-muted-foreground"
        key={key}
        htmlFor={`${fieldId}-${key}`}
      >
        <span className={compact ? "sr-only" : undefined}>{t(`textLayout.${key}`)}</span>
        <Input
          key={`${texts.map((s) => s.id).join()}-${value}`}
          id={`${fieldId}-${key}`}
          type="number"
          className="h-8 min-w-0 rounded-[6px] bg-background px-2 text-xs tabular-nums"
          aria-label={t(`textLayout.${key}`)}
          defaultValue={value}
          min={min}
          max={max}
          step={step}
          placeholder={t("textLayout.mixed")}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (!isComposingKey(e.nativeEvent) && e.key === "Enter") e.currentTarget.blur();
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
  if (compact)
    return (
      <fieldset
        disabled={locked || loading}
        aria-label={t("textLayout.title")}
        data-testid="text-layout-toolbar"
        className="flex min-w-0 items-center gap-1.5"
      >
        <div className="min-w-0 flex-1">
          {" "}
          <Select value={shared("fontId") ? layout.fontId : ""} onValueChange={changeFont}>
            <SelectTrigger
              className="h-8 min-w-0 rounded-[6px] bg-background px-2 text-xs tabular-nums"
              aria-label={t("textLayout.font")}
            >
              <SelectValue placeholder={t("textLayout.mixed")} />
            </SelectTrigger>
            <SelectContent className="z-[310]">
              {BRAND_FONTS.map((font) => (
                <SelectItem key={font.id} value={font.id}>
                  {font.familyName}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="w-16 shrink-0">{numeric("fontSize", 1, 2048)}</div>
        <input
          type="color"
          aria-label={t("textLayout.color")}
          className="h-8 w-8 shrink-0 cursor-pointer appearance-none rounded-[6px] border border-input bg-background p-1 [&::-webkit-color-swatch-wrapper]:p-0 [&::-webkit-color-swatch]:rounded-[3px] [&::-webkit-color-swatch]:border-0"
          value={layout.color}
          onChange={(e) => update({ color: e.target.value })}
        />

        <Popover>
          <PopoverTrigger asChild>
            <Button
              size="sm"
              variant="ghost"
              className="h-8 w-8 shrink-0 rounded-[6px] p-0"
              aria-label={t("textLayout.more")}
              title={t("textLayout.more")}
            >
              <SlidersHorizontalIcon />
            </Button>
          </PopoverTrigger>
          <PopoverContent
            side="bottom"
            align="end"
            collisionPadding={8}
            className="z-[300] w-72 max-w-[calc(100vw-16px)] max-h-[min(65dvh,var(--radix-popover-content-available-height))] overflow-x-hidden overflow-y-auto overscroll-contain rounded-[10px] p-3"
            onOpenAutoFocus={(e) => e.preventDefault()}
            onCloseAutoFocus={(e) => e.preventDefault()}
            onWheel={(e) => {
              if (e.deltaX) e.preventDefault();
              e.stopPropagation();
            }}
          >
            <TextLayoutPanel />
          </PopoverContent>
        </Popover>
      </fieldset>
    );
  return (
    <div className="min-w-0">
      <fieldset
        disabled={locked || loading}
        className="min-w-0 space-y-3"
        data-testid="text-layout-panel"
      >
        <legend className="mb-2 text-xs font-semibold">{t("textLayout.title")}</legend>
        {texts.some((shape) => shape.meta.fontApproximation) && (
          <p className="text-xs text-muted-foreground">{t("textLayout.fontApproximation")}</p>
        )}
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
        <div className="space-y-1.5">
          <span className="text-[11px] text-muted-foreground">{t("textLayout.font")}</span>
          <Select value={shared("fontId") ? layout.fontId : ""} onValueChange={changeFont}>
            <SelectTrigger
              className="h-8 min-w-0 rounded-[6px] bg-background px-2 text-xs tabular-nums"
              aria-label={t("textLayout.font")}
            >
              <SelectValue placeholder={t("textLayout.mixed")} />
            </SelectTrigger>
            <SelectContent className="z-[310]">
              {BRAND_FONTS.map((font) => (
                <SelectItem key={font.id} value={font.id}>
                  {font.familyName}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="grid grid-cols-2 gap-2">
          {numeric("fontSize", 1, 2048)}
          {numeric("fontWeight", 100, 900, 100)}
        </div>
        <label className="flex min-w-0 items-center justify-between gap-2 text-[11px] text-muted-foreground">
          {t("textLayout.color")}
          <input
            type="color"
            aria-label={t("textLayout.color")}
            className="h-8 w-16 shrink-0 cursor-pointer appearance-none rounded-[6px] border border-input bg-background p-1 [&::-webkit-color-swatch-wrapper]:p-0 [&::-webkit-color-swatch]:rounded-[3px] [&::-webkit-color-swatch]:border-0"
            value={layout.color}
            onChange={(e) => update({ color: e.target.value })}
          />
        </label>
        <div className="space-y-1.5">
          <span className="text-[11px] text-muted-foreground">{t("textLayout.align")}</span>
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
                texts.map((s) => ({
                  id: s.id,
                  type: "text" as const,
                  props: { textAlign: value },
                })),
              );
              requestCanvasSave();
            }}
          >
            <SelectTrigger
              className="h-8 min-w-0 rounded-[6px] bg-background px-2 text-xs tabular-nums"
              aria-label={t("textLayout.align")}
            >
              <SelectValue placeholder={t("textLayout.mixed")} />
            </SelectTrigger>
            <SelectContent className="z-[310]">
              {(["start", "middle", "end"] as const).map((v) => (
                <SelectItem key={v} value={v}>
                  {t(`textLayout.${v}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="grid grid-cols-2 gap-2">
          {numeric("lineHeight", 0.5, 5, 0.1)}
          {numeric("letterSpacing", -100, 500, 0.5)}
        </div>
        <div className="space-y-1.5">
          <span className="text-[11px] text-muted-foreground">{t("textLayout.box")}</span>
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
            <SelectTrigger
              className="h-8 min-w-0 rounded-[6px] bg-background px-2 text-xs tabular-nums"
              aria-label={t("textLayout.box")}
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="z-[310]">
              <SelectItem value="auto">{t("textLayout.autoWidth")}</SelectItem>
              <SelectItem value="fixed">{t("textLayout.autoHeight")}</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <details className="border-t border-border/60 pt-2">
          <summary className="cursor-pointer rounded py-1 text-xs text-muted-foreground hover:text-foreground focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-ring">
            {t("textLayout.effects")}
          </summary>
          <div className="grid grid-cols-2 gap-2 pt-2">
            {numeric("strokeWidth", 0, 30)}
            <label className="grid gap-1.5 text-[11px] text-muted-foreground">
              {t("textLayout.strokeColor")}
              <input
                className="h-8 w-full min-w-0 cursor-pointer appearance-none rounded-[6px] border border-input bg-background p-1 [&::-webkit-color-swatch-wrapper]:p-0 [&::-webkit-color-swatch]:rounded-[3px] [&::-webkit-color-swatch]:border-0"
                type="color"
                aria-label={t("textLayout.strokeColor")}
                value={layout.strokeColor}
                onChange={(e) => update({ strokeColor: e.target.value })}
              />
            </label>
            {numeric("shadowBlur", 0, 100)}
          </div>
        </details>
        <p className="text-[11px] leading-4 text-muted-foreground">{t("textLayout.resizeHint")}</p>
      </fieldset>
    </div>
  );
}

function NativeTextControls({
  texts,
  locked,
  onFont,
}: {
  texts: TLTextShape[];
  locked: boolean;
  onFont: (id: string) => void;
}) {
  const editor = useEditor();
  const { t } = useTranslation("canvas");
  const size =
    (getTextLayout(texts[0])?.fontSize ?? FONT_SIZES[texts[0].props.size]) * texts[0].props.scale;
  const sharedSize = texts.every(
    (s) => (getTextLayout(s)?.fontSize ?? FONT_SIZES[s.props.size]) * s.props.scale === size,
  );
  return (
    <fieldset
      disabled={locked}
      className="flex min-w-0 items-center gap-2"
      aria-label={t("textLayout.title")}
      data-testid="text-layout-toolbar"
    >
      <Select value="native" onValueChange={onFont}>
        <SelectTrigger
          className="h-8 min-w-0 flex-1 rounded-[6px] bg-background px-2 text-xs"
          aria-label={t("textLayout.font")}
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent className="z-[310]">
          <SelectItem value="native" disabled>
            {texts.every((s) => !getTextLayout(s) && s.props.font === texts[0].props.font)
              ? t(`textLayout.nativeFonts.${texts[0].props.font}`)
              : t("textLayout.mixed")}
          </SelectItem>
          {BRAND_FONTS.map((font) => (
            <SelectItem key={font.id} value={font.id}>
              {font.familyName}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Input
        key={`${texts.map((s) => s.id).join()}-${size}`}
        className="h-8 w-20 shrink-0 rounded-[6px] bg-background px-2 text-xs"
        type="number"
        aria-label={t("textLayout.fontSize")}
        min={1}
        max={2048}
        defaultValue={sharedSize ? Math.round(size * 100) / 100 : ""}
        placeholder={t("textLayout.mixed")}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (!isComposingKey(e.nativeEvent) && e.key === "Enter") e.currentTarget.blur();
        }}
        onBlur={(e) => {
          const n = Number(e.currentTarget.value);
          if (!Number.isFinite(n) || n < 1 || n > 2048) {
            e.currentTarget.value = sharedSize ? String(size) : "";
            return;
          }
          const current = texts.map((s) => editor.getShape<TLTextShape>(s.id));
          if (current.some((s) => !s || editor.isShapeOrAncestorLocked(s))) return;
          if (
            current.some(
              (s) =>
                getTextLayout(s!) &&
                !textLayoutSchema.shape.fontSize.safeParse(n / s!.props.scale).success,
            )
          ) {
            e.currentTarget.value = sharedSize ? String(size) : "";
            return;
          }
          editor.markHistoryStoppingPoint();
          editor.updateShapes(
            current.map((s) => {
              const layout = getTextLayout(s!);
              if (layout)
                return {
                  id: s!.id,
                  type: "text" as const,
                  meta: sanitizeSerializableMeta({
                    ...s!.meta,
                    textLayout: { ...layout, fontSize: n / s!.props.scale },
                  }),
                };
              const scale = n / FONT_SIZES[s!.props.size];
              return {
                id: s!.id,
                type: "text" as const,
                props: { scale, w: (s!.props.w * s!.props.scale) / scale },
              };
            }),
          );
          requestCanvasSave();
        }}
      />
    </fieldset>
  );
}
